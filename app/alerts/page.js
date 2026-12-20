"use client";

import { useState, useEffect } from "react";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Sliders,
  Mail,
  MessageSquare,
  Smartphone,
  Send,
  Save,
  RefreshCw,
  Unlink,
  ExternalLink,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { ekisaanApi } from "@/services/api";
import AlertCard from "@/components/AlertCard";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function AlertsPage() {
  const { alerts, markAllAlertsAsRead, fields, activeFieldId, t, language } = useApp();
  const alertT = t.alertSection;

  const [filter, setFilter] = useState("ALL"); // ALL, CRITICAL, WARNING, INFO
  const [pushStatus, setPushStatus] = useState("");
  const [showConfig, setShowConfig] = useState(false);
  const [configFieldId, setConfigFieldId] = useState(activeFieldId || "");
  const [channelStatus, setChannelStatus] = useState(null);
  const [fieldConfig, setFieldConfig] = useState(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingDelivery, setTestingDelivery] = useState(false);
  const [configNotice, setConfigNotice] = useState("");
  const [deliveries, setDeliveries] = useState([]);
  const [telegramStatus, setTelegramStatus] = useState(null);
  const [telegramLoading, setTelegramLoading] = useState(false);

  useEffect(() => {
    if (!configFieldId && fields.length > 0) {
      setConfigFieldId(activeFieldId || fields[0].id);
    }
  }, [fields, activeFieldId, configFieldId]);

  useEffect(() => {
    if (!showConfig || !ekisaanApi.getToken()) return;
    ekisaanApi.getNotificationChannelsStatus().then((res) => {
      if (res) setChannelStatus(res);
    });
    ekisaanApi.getTelegramStatus(true).then((res) => {
      if (res) setTelegramStatus(res);
    });
  }, [showConfig]);

  useEffect(() => {
    if (!showConfig || !configFieldId || !ekisaanApi.getToken()) return;
    ekisaanApi.getFieldAlertConfig(configFieldId).then((res) => {
      if (res) setFieldConfig(res);
    });
    ekisaanApi.getAlertDeliveries(15, configFieldId).then((res) => {
      if (res?.deliveries) setDeliveries(res.deliveries);
    });
  }, [showConfig, configFieldId]);

  const handleEnablePush = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushStatus("Browser notifications are not supported on this device.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      setPushStatus("Notification permission was not granted.");
      return;
    }
    try {
      const vapid = await ekisaanApi.getVapidPublicKey();
      if (!("serviceWorker" in navigator)) {
        setPushStatus("Service workers are not supported in this browser.");
        return;
      }
      if (!vapid?.configured || !vapid?.publicKey) {
        setPushStatus("VAPID_PUBLIC_KEY is not configured on the backend server.");
        return;
      }
      let reg = await navigator.serviceWorker.getRegistration("/sw.js");
      if (!reg) {
        reg = await navigator.serviceWorker.register("/sw.js");
      }
      const readyReg = await navigator.serviceWorker.ready;
      let sub = await readyReg.pushManager.getSubscription();
      if (!sub) {
        sub = await readyReg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
        });
      }
      const saved = await ekisaanApi.subscribeWebPush(sub);
      if (!saved?.success) {
        throw new Error("Backend did not confirm Push subscription storage.");
      }
      setPushStatus("Web Push notifications enabled and registered with server.");
    } catch (err) {
      setPushStatus(
        `Web Push setup failed: ${err?.message || "Check HTTPS/localhost and Push API permissions."}`
      );
    }
  };

  const handleConnectTelegram = async () => {
    setTelegramLoading(true);
    setConfigNotice("");
    try {
      const res = await ekisaanApi.createTelegramLinkToken();
      if (res?.deep_link) {
        window.open(res.deep_link, "_blank", "noopener,noreferrer");
        setConfigNotice(
          `Telegram link opened (@${res.bot_username || "bot"}). Press Start in Telegram, then click "${alertT.refreshStatus || "Refresh Status"}".`
        );
      }
    } catch (err) {
      setConfigNotice(err?.message || "Failed to create Telegram link.");
    } finally {
      setTelegramLoading(false);
    }
  };

  const handleRefreshTelegram = async () => {
    setTelegramLoading(true);
    try {
      const res = await ekisaanApi.getTelegramStatus(true);
      if (res) setTelegramStatus(res);
    } finally {
      setTelegramLoading(false);
    }
  };

  const handleDisconnectTelegram = async () => {
    setTelegramLoading(true);
    setConfigNotice("");
    try {
      await ekisaanApi.disconnectTelegram();
      const res = await ekisaanApi.getTelegramStatus(false);
      if (res) setTelegramStatus(res);
      if (fieldConfig) {
        setFieldConfig({ ...fieldConfig, enable_telegram: false });
      }
      setConfigNotice("Telegram account disconnected.");
    } catch (err) {
      setConfigNotice(err?.message || "Failed to disconnect Telegram.");
    } finally {
      setTelegramLoading(false);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!configFieldId || !fieldConfig) return;
    setSavingConfig(true);
    setConfigNotice("");
    try {
      const updated = await ekisaanApi.updateFieldAlertConfig(configFieldId, {
        critical_low: Number(fieldConfig.critical_low),
        warning_low: Number(fieldConfig.warning_low),
        optimal_min: Number(fieldConfig.optimal_min ?? 32),
        optimal_max: Number(fieldConfig.optimal_max ?? 48),
        critical_high: Number(fieldConfig.critical_high ?? 60),
        rain_probability_threshold: Number(fieldConfig.rain_probability_threshold),
        ml_urgency_threshold: Number(fieldConfig.ml_urgency_threshold),
        enable_web_push: Boolean(fieldConfig.enable_web_push),
        enable_sms: Boolean(fieldConfig.enable_sms),
        enable_telegram: Boolean(fieldConfig.enable_telegram),
        enable_email: Boolean(fieldConfig.enable_email),
        sms_phone: fieldConfig.sms_phone || "",
        supervisor_email: fieldConfig.supervisor_email || "",
      });
      setFieldConfig(updated);
      setConfigNotice("Per-field thresholds and notification channels saved.");
    } catch (err) {
      setConfigNotice(err.message || "Failed to save configuration.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestDelivery = async () => {
    if (!configFieldId) return;
    setTestingDelivery(true);
    setConfigNotice("");
    try {
      const res = await ekisaanApi.testAlertDelivery(
        configFieldId,
        fieldConfig
          ? {
              enable_web_push: Boolean(fieldConfig.enable_web_push),
              enable_sms: Boolean(fieldConfig.enable_sms),
              enable_telegram: Boolean(fieldConfig.enable_telegram),
              enable_email: Boolean(fieldConfig.enable_email),
              sms_phone: fieldConfig.sms_phone || "",
              supervisor_email: fieldConfig.supervisor_email || "",
              language,
            }
          : { language }
      );
      const deliv = await ekisaanApi.getAlertDeliveries(15, configFieldId);
      if (deliv?.deliveries) setDeliveries(deliv.deliveries);
      const summary = (res?.deliveries || [])
        .map((d) => `${d.channel}: ${d.status}${d.detail ? ` (${d.detail})` : ""}`)
        .join(" | ");
      setConfigNotice(summary || "Test delivery completed.");
    } catch (err) {
      setConfigNotice(err?.message || "Failed to trigger test delivery.");
    } finally {
      setTestingDelivery(false);
    }
  };

  const localizedAlerts = alerts.map((a) => ({
    ...a,
    title:
      language === "kn"
        ? a.title_kn || a.title
        : language === "hi"
        ? a.title_hi || a.title
        : a.title_en || a.title,
    message:
      language === "kn"
        ? a.message_kn || a.message
        : language === "hi"
        ? a.message_hi || a.message
        : a.message_en || a.message,
  }));

  const unreadCount = localizedAlerts.filter((a) => !a.isRead).length;

  const filteredAlerts = localizedAlerts.filter((a) => {
    if (filter === "ALL") return true;
    if (filter === "CRITICAL") return a.severity === "Critical";
    if (filter === "WARNING") return a.severity === "Warning";
    if (filter === "INFO") return a.severity === "Information";
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-800 flex items-center justify-center">
              <Bell className="w-5 h-5 text-rose-700" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                {alertT.title}
                {unreadCount > 0 && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500 text-white font-extrabold">
                    {unreadCount} {alertT.unread}
                  </span>
                )}
              </h1>
              <p className="text-xs text-slate-500">{alertT.subtitle}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleEnablePush}
            className="px-4 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs sm:text-sm border border-emerald-200 transition-all flex items-center gap-2 shrink-0"
          >
            <Bell className="w-4 h-4 text-emerald-700" />
            <span>Enable Push Alerts</span>
          </button>

          <button
            type="button"
            onClick={() => setShowConfig((prev) => !prev)}
            className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm border border-slate-200 transition-all flex items-center gap-2 shrink-0"
          >
            <Sliders className="w-4 h-4 text-emerald-700" />
            <span>{alertT.thresholdsChannels || "Thresholds & Channels"}</span>
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAlertsAsRead}
              className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs sm:text-sm border border-slate-200 transition-all flex items-center gap-2 shrink-0"
            >
              <CheckCheck className="w-4 h-4 text-emerald-600" />
              <span>{alertT.markAllRead}</span>
            </button>
          )}
        </div>
      </div>

      {pushStatus && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
          {pushStatus}
        </div>
      )}

      {/* Per-Field Thresholds & Multi-Channel Notification Config */}
      {showConfig && (
        <section
          aria-label="Per-Field Alert Thresholds and Multi-Channel Delivery"
          className="bg-white rounded-3xl p-5 sm:p-6 border border-emerald-200 shadow-sm space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                {alertT.configTitle || "Per-Field Thresholds & Multi-Channel Delivery"}
              </h2>
              <p className="text-xs text-slate-500">
                {alertT.configDesc || "Configure moisture/ML triggers and Web Push, Twilio SMS, Telegram Bot, and Email (SendGrid / SMTP) delivery per field."}
              </p>
            </div>
            {fields.length > 0 && (
              <select
                value={configFieldId}
                onChange={(e) => setConfigFieldId(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-bold text-slate-800"
              >
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.cropType})
                  </option>
                ))}
              </select>
            )}
          </div>

          {channelStatus && (
            <div className="flex flex-wrap gap-2 text-xs">
              <span className={`px-2.5 py-1 rounded-full font-bold border ${channelStatus.web_push_configured ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                Web Push (VAPID): {channelStatus.web_push_configured ? "Configured" : "Not Set"}
              </span>
              <span className={`px-2.5 py-1 rounded-full font-bold border ${channelStatus.sms_configured ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                SMS (Twilio): {channelStatus.sms_configured ? "Configured" : "Not Set"}
              </span>
              <span className={`px-2.5 py-1 rounded-full font-bold border ${channelStatus.telegram_configured ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                Telegram Bot: {channelStatus.telegram_configured ? "Configured" : "Not Set"}
              </span>
              <span className={`px-2.5 py-1 rounded-full font-bold border ${channelStatus.email_configured ? "bg-emerald-50 text-emerald-800 border-emerald-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                Email (SendGrid / SMTP): {channelStatus.email_configured ? "Configured" : "Not Set"}
              </span>
            </div>
          )}

          {fieldConfig && (
            <form onSubmit={handleSaveConfig} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-600">Critical Low Moisture (%)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={fieldConfig.critical_low}
                    onChange={(e) => setFieldConfig({ ...fieldConfig, critical_low: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-600">Warning Low Moisture (%)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={fieldConfig.warning_low}
                    onChange={(e) => setFieldConfig({ ...fieldConfig, warning_low: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-600">Rain Alert Threshold (%)</span>
                  <input
                    type="number"
                    step="5"
                    value={fieldConfig.rain_probability_threshold}
                    onChange={(e) => setFieldConfig({ ...fieldConfig, rain_probability_threshold: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-600">ML Alert Urgency Trigger</span>
                  <select
                    value={fieldConfig.ml_urgency_threshold}
                    onChange={(e) => setFieldConfig({ ...fieldConfig, ml_urgency_threshold: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold bg-white"
                  >
                    <option value={2}>Advisable &amp; Critical (2+)</option>
                    <option value={3}>Critical Only (3)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                <label className="p-3 rounded-2xl border border-slate-200 flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(fieldConfig.enable_web_push)}
                    onChange={(e) => setFieldConfig({ ...fieldConfig, enable_web_push: e.target.checked })}
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">Web Push (Android Chrome)</div>
                    <div className="text-slate-500">Browser Push API notifications</div>
                  </div>
                </label>

                <div className="p-3 rounded-2xl border border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-900">
                    <input
                      type="checkbox"
                      checked={Boolean(fieldConfig.enable_sms)}
                      onChange={(e) => setFieldConfig({ ...fieldConfig, enable_sms: e.target.checked })}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    <MessageSquare className="w-4 h-4 text-sky-700" />
                    <span>SMS Alerts (Farmer Phone)</span>
                  </label>
                  <input
                    type="tel"
                    placeholder="+91 9876543210"
                    value={fieldConfig.sms_phone || ""}
                    onChange={(e) =>
                      setFieldConfig({
                        ...fieldConfig,
                        sms_phone: e.target.value,
                        enable_sms: e.target.value.trim() ? true : fieldConfig.enable_sms,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>

                <div className="p-3 rounded-2xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-900">
                      <input
                        type="checkbox"
                        checked={Boolean(fieldConfig.enable_telegram)}
                        onChange={(e) => setFieldConfig({ ...fieldConfig, enable_telegram: e.target.checked })}
                        className="w-4 h-4 accent-emerald-700"
                      />
                      <Send className="w-4 h-4 text-sky-600" />
                      <span>{alertT.telegramTitle || "Telegram Alerts"}</span>
                    </label>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        telegramStatus?.connected
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {telegramStatus?.connected
                        ? alertT.telegramConnected || "Connected"
                        : alertT.telegramNotConnected || "Not Connected"}
                    </span>
                  </div>

                  {telegramStatus?.connected ? (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span className="truncate font-semibold">
                        {telegramStatus.telegram_username
                          ? `@${telegramStatus.telegram_username}`
                          : telegramStatus.first_name || "Linked"}
                      </span>
                      <button
                        type="button"
                        onClick={handleDisconnectTelegram}
                        disabled={telegramLoading}
                        className="text-rose-700 hover:underline font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Unlink className="w-3 h-3" />
                        <span>{alertT.disconnectTelegram || "Disconnect"}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-[11px] text-slate-500 leading-snug">
                        {alertT.telegramConnectHint || "Link your Telegram account once to receive instant farm alerts."}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={handleConnectTelegram}
                          disabled={telegramLoading || !channelStatus?.telegram_configured}
                          className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>{alertT.connectTelegram || "Connect Telegram"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleRefreshTelegram}
                          disabled={telegramLoading}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{alertT.refreshStatus || "Refresh Status"}</span>
                        </button>
                      </div>
                      {telegramStatus?.bot_error && (
                        <p className="text-[10px] text-rose-600">{telegramStatus.bot_error}</p>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-2xl border border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-900">
                    <input
                      type="checkbox"
                      checked={Boolean(fieldConfig.enable_email)}
                      onChange={(e) => setFieldConfig({ ...fieldConfig, enable_email: e.target.checked })}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    <Mail className="w-4 h-4 text-amber-700" />
                    <span>Email Alerts (Supervisor)</span>
                  </label>
                  <input
                    type="email"
                    placeholder="supervisor@farm.org"
                    value={fieldConfig.supervisor_email || ""}
                    onChange={(e) =>
                      setFieldConfig({
                        ...fieldConfig,
                        supervisor_email: e.target.value,
                        enable_email: e.target.value.trim() ? true : fieldConfig.enable_email,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {configNotice && (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
                  {configNotice}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingConfig ? (alertT.savingSettings || "Saving...") : (alertT.saveSettings || "Save Field Settings")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestDelivery}
                  disabled={testingDelivery}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{testingDelivery ? (alertT.testingDelivery || "Testing...") : (alertT.testDelivery || "Test Multi-Channel Delivery")}</span>
                </button>
              </div>
            </form>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {alertT.recentDeliveryLog || "Recent Delivery Log (Selected Field)"}
            </h3>
            {deliveries.length === 0 ? (
              <p className="text-xs text-slate-400">
                {alertT.noDeliveryLogs || "No delivery logs yet for this field."}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {deliveries.map((d) => (
                  <div
                    key={d.id}
                    className="text-xs flex flex-col gap-1 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">
                        {d.channel} {d.recipient ? `→ ${d.recipient}` : ""}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          d.status === "SENT"
                            ? "bg-emerald-100 text-emerald-800"
                            : d.status === "FAILED"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    {d.detail && (
                      <p className="text-[11px] text-slate-500 break-words">{d.detail}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Severity Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "ALL", label: `${alertT.allAlerts} (${alerts.length})` },
          {
            id: "CRITICAL",
            label: `${alertT.critical} (${
              alerts.filter((a) => a.severity === "Critical").length
            })`,
          },
          {
            id: "WARNING",
            label: `${alertT.warning} (${
              alerts.filter((a) => a.severity === "Warning").length
            })`,
          },
          {
            id: "INFO",
            label: `${alertT.info} (${
              alerts.filter((a) => a.severity === "Information").length
            })`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all shrink-0 ${
              filter === tab.id
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Alert Cards List */}
      {filteredAlerts.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 space-y-2">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <h3 className="font-bold text-slate-900 text-base">No Active Alerts</h3>
          <p className="text-xs text-slate-500">{alertT.noAlerts}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAlerts.map((alert) => (
            <AlertCard key={alert.id} alert={alert} />
          ))}
        </div>
      )}
    </div>
  );
}
