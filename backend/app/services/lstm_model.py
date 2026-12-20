import logging
import os
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
import torch
import torch.nn as nn
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from torch.utils.data import DataLoader, TensorDataset

logger = logging.getLogger("ekisaan.lstm")


class IrrigationLSTM(nn.Module):
    """
    Multi-task PyTorch LSTM network for Smart Irrigation prediction.
    Takes sequence tensors of shape (batch, seq_len, input_dim) and outputs:
      - cls_logits: binary irrigation_required logit
      - urg_logits: 4-class urgency_level logits (0..3)
      - reg_out: predicted recommended_water_liters (scaled)
    """

    def __init__(self, input_dim: int, hidden_dim: int = 64, num_layers: int = 2, dropout: float = 0.2):
        super().__init__()
        self.lstm = nn.LSTM(
            input_size=input_dim,
            hidden_size=hidden_dim,
            num_layers=num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )
        self.shared_fc = nn.Sequential(
            nn.Linear(hidden_dim, 64),
            nn.ReLU(),
            nn.Dropout(0.15),
        )
        self.cls_head = nn.Linear(64, 1)
        self.urg_head = nn.Linear(64, 4)
        self.reg_head = nn.Linear(64, 1)

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        lstm_out, _ = self.lstm(x)
        last_hidden = lstm_out[:, -1, :]
        feat = self.shared_fc(last_hidden)
        cls_logit = self.cls_head(feat).squeeze(-1)
        urg_logits = self.urg_head(feat)
        reg_val = self.reg_head(feat).squeeze(-1)
        return cls_logit, urg_logits, reg_val


class LSTMTrainer:
    """Trains, saves, loads, and runs inference with the PyTorch IrrigationLSTM."""

    @staticmethod
    def _to_dense_array(arr: Any) -> np.ndarray:
        if hasattr(arr, "toarray"):
            arr = arr.toarray()
        return np.asarray(arr, dtype=np.float32)

    @staticmethod
    def build_sliding_windows(
        X_np: np.ndarray,
        y_cls: np.ndarray,
        y_urg: np.ndarray,
        y_reg: np.ndarray,
        seq_len: int = 7,
        group_ids: Optional[List[str]] = None,
    ) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        """
        Builds chronological sliding-window sequences of shape (N, seq_len, input_dim)
        grouped by field_id. Left-pads shorter prefixes gracefully.
        """
        n = len(X_np)
        if n == 0:
            return np.empty((0, seq_len, X_np.shape[1]), dtype=np.float32), y_cls, y_urg, y_reg

        if group_ids is None or len(group_ids) != n:
            group_ids = ["default"] * n

        groups: Dict[str, List[int]] = {}
        for idx, gid in enumerate(group_ids):
            groups.setdefault(str(gid), []).append(idx)

        seqs, out_cls, out_urg, out_reg = [], [], [], []
        for idxs in groups.values():
            for pos, cur_idx in enumerate(idxs):
                start_pos = max(0, pos - seq_len + 1)
                win_idxs = idxs[start_pos : pos + 1]
                win = X_np[win_idxs]
                if len(win) < seq_len:
                    pad_count = seq_len - len(win)
                    pad = np.repeat(win[:1], pad_count, axis=0)
                    win = np.concatenate([pad, win], axis=0)
                seqs.append(win)
                out_cls.append(y_cls[cur_idx])
                out_urg.append(y_urg[cur_idx])
                out_reg.append(y_reg[cur_idx])

        return (
            np.asarray(seqs, dtype=np.float32),
            np.asarray(out_cls, dtype=np.float32),
            np.asarray(out_urg, dtype=np.int64),
            np.asarray(out_reg, dtype=np.float32),
        )

    @classmethod
    def train_and_evaluate(
        cls,
        preprocessor: Any,
        X_train: Any,
        X_test: Any,
        y_train_cls: Any,
        y_test_cls: Any,
        y_train_urg: Any,
        y_test_urg: Any,
        y_train_reg: Any,
        y_test_reg: Any,
        model_dir: str,
        epochs: int = 60,
        batch_size: int = 32,
        lr: float = 1e-3,
        seq_len: int = 7,
        train_groups: Optional[List[str]] = None,
        test_groups: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        torch.manual_seed(42)
        np.random.seed(42)

        X_tr_np = cls._to_dense_array(preprocessor.transform(X_train))
        X_te_np = cls._to_dense_array(preprocessor.transform(X_test))

        input_dim = X_tr_np.shape[1]
        X_tr_win, y_tr_cls_arr, y_tr_urg_arr, y_tr_reg_arr = cls.build_sliding_windows(
            X_tr_np,
            np.asarray(y_train_cls, dtype=np.float32),
            np.asarray(y_train_urg, dtype=np.int64),
            np.asarray(y_train_reg, dtype=np.float32),
            seq_len=seq_len,
            group_ids=train_groups,
        )
        X_te_win, y_te_cls_arr, y_te_urg_arr, y_te_reg_arr = cls.build_sliding_windows(
            X_te_np,
            np.asarray(y_test_cls, dtype=np.float32),
            np.asarray(y_test_urg, dtype=np.int64),
            np.asarray(y_test_reg, dtype=np.float32),
            seq_len=seq_len,
            group_ids=test_groups,
        )

        X_tr_seq = torch.tensor(X_tr_win, dtype=torch.float32)
        X_te_seq = torch.tensor(X_te_win, dtype=torch.float32)

        y_tr_cls_t = torch.tensor(y_tr_cls_arr, dtype=torch.float32)
        y_tr_urg_t = torch.tensor(y_tr_urg_arr, dtype=torch.int64)

        reg_mean = float(np.mean(y_tr_reg_arr))
        reg_std = float(np.std(y_tr_reg_arr)) or 1.0
        y_tr_reg_scaled = torch.tensor((y_tr_reg_arr - reg_mean) / reg_std, dtype=torch.float32)

        dataset = TensorDataset(X_tr_seq, y_tr_cls_t, y_tr_urg_t, y_tr_reg_scaled)
        loader = DataLoader(dataset, batch_size=batch_size, shuffle=True)

        model = IrrigationLSTM(input_dim=input_dim, hidden_dim=64, num_layers=2, dropout=0.2)
        optimizer = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=1e-4)
        cls_loss_fn = nn.BCEWithLogitsLoss()
        urg_loss_fn = nn.CrossEntropyLoss()
        reg_loss_fn = nn.SmoothL1Loss()

        model.train()
        for epoch in range(epochs):
            for bx, b_cls, b_urg, b_reg in loader:
                optimizer.zero_grad()
                p_cls, p_urg, p_reg = model(bx)
                loss = (
                    cls_loss_fn(p_cls, b_cls)
                    + urg_loss_fn(p_urg, b_urg)
                    + 1.5 * reg_loss_fn(p_reg, b_reg)
                )
                loss.backward()
                optimizer.step()

        model.eval()
        with torch.no_grad():
            te_cls_logit, te_urg_logits, te_reg_scaled = model(X_te_seq)
            te_cls_probs = torch.sigmoid(te_cls_logit).numpy()
            te_cls_preds = (te_cls_probs >= 0.5).astype(int)
            te_urg_preds = torch.argmax(te_urg_logits, dim=1).numpy()
            te_reg_preds = np.clip(te_reg_scaled.numpy() * reg_std + reg_mean, 0.0, None)

        cls_acc = float(accuracy_score(y_te_cls_arr, te_cls_preds))
        cls_prec = float(precision_score(y_te_cls_arr, te_cls_preds, average="weighted", zero_division=0))
        cls_rec = float(recall_score(y_te_cls_arr, te_cls_preds, average="weighted", zero_division=0))
        cls_f1 = float(f1_score(y_te_cls_arr, te_cls_preds, average="weighted", zero_division=0))
        urg_acc = float(accuracy_score(y_te_urg_arr, te_urg_preds))
        r2 = float(r2_score(y_te_reg_arr, te_reg_preds))
        mae = float(mean_absolute_error(y_te_reg_arr, te_reg_preds))
        rmse = float(np.sqrt(mean_squared_error(y_te_reg_arr, te_reg_preds)))

        os.makedirs(model_dir, exist_ok=True)
        pt_path = os.path.join(model_dir, "lstm_irrigation.pt")
        prep_path = os.path.join(model_dir, "lstm_preprocessor.joblib")

        joblib.dump(preprocessor, prep_path)
        torch.save(
            {
                "state_dict": model.state_dict(),
                "input_dim": input_dim,
                "hidden_dim": 64,
                "num_layers": 2,
                "seq_len": seq_len,
                "reg_mean": reg_mean,
                "reg_std": reg_std,
            },
            pt_path,
        )

        logger.info(
            f"LSTM training complete! Acc: {cls_acc*100:.2f}%, F1: {cls_f1:.4f}, R²: {r2:.4f}, MAE: {mae:.1f}L, RMSE: {rmse:.1f}L"
        )
        return {
            "algorithm": f"PyTorch LSTM (hidden=64, layers=2, seq_len={seq_len}, epochs={epochs})",
            "classifier_accuracy": round(cls_acc, 4),
            "classifier_precision": round(cls_prec, 4),
            "classifier_recall": round(cls_rec, 4),
            "classifier_f1": round(cls_f1, 4),
            "urgency_accuracy": round(urg_acc, 4),
            "regressor_r2": round(r2, 4),
            "regressor_mae_liters": round(mae, 1),
            "regressor_rmse_liters": round(rmse, 1),
            "seq_len": seq_len,
            "epochs": epochs,
            "hidden_size": 64,
        }

    @classmethod
    def predict_sequence(cls, model_dir: str, input_df: Any) -> Optional[Dict[str, Any]]:
        """Runs inference using the saved PyTorch LSTM model."""
        pt_path = os.path.join(model_dir, "lstm_irrigation.pt")
        prep_path = os.path.join(model_dir, "lstm_preprocessor.joblib")
        if not (os.path.exists(pt_path) and os.path.exists(prep_path)):
            return None

        ckpt = torch.load(pt_path, map_location="cpu", weights_only=True)
        preprocessor = joblib.load(prep_path)

        model = IrrigationLSTM(
            input_dim=ckpt["input_dim"],
            hidden_dim=ckpt.get("hidden_dim", 64),
            num_layers=ckpt.get("num_layers", 2),
        )
        model.load_state_dict(ckpt["state_dict"])
        model.eval()

        X_np = cls._to_dense_array(preprocessor.transform(input_df))
        # Treat multiple rows in input_df as sequential timesteps (1, seq_len, input_dim)
        X_seq = torch.tensor(X_np[np.newaxis, :, :], dtype=torch.float32)

        with torch.no_grad():
            cls_logit, urg_logits, reg_scaled = model(X_seq)
            prob = float(torch.sigmoid(cls_logit).item())
            irr_pred = 1 if prob >= 0.5 else 0
            urg_pred = int(torch.argmax(urg_logits, dim=1).item())
            water_pred = float(
                max(0.0, round(float(reg_scaled.item()) * ckpt["reg_std"] + ckpt["reg_mean"], 1))
            )

        return {
            "irrigation_required": irr_pred,
            "confidence": round(max(prob, 1.0 - prob), 3),
            "urgency_level": urg_pred,
            "recommended_water_liters": water_pred,
        }
