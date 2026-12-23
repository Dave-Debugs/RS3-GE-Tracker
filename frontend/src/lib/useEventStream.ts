import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { playAlertChime } from "./sound";

export type StreamStatus = "live" | "connecting" | "offline";

interface Options {
  soundEnabled: boolean;
  onAlertEvent: (title: string, message: string, kind: "alert" | "slot") => void;
}

export function useEventStream({ soundEnabled, onAlertEvent }: Options): StreamStatus {
  const qc = useQueryClient();
  const [status, setStatus] = useState<StreamStatus>("connecting");
  const soundRef = useRef(soundEnabled);
  const cbRef = useRef(onAlertEvent);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    cbRef.current = onAlertEvent;
  }, [onAlertEvent]);

  useEffect(() => {
    if (typeof EventSource === "undefined") {
      setStatus("offline");
      return;
    }

    const es = new EventSource("/api/events");
    setStatus("connecting");

    const onConnected = () => setStatus("live");
    const onPing = () => setStatus("live");

    const onCycle = () => {
      setStatus("live");
      qc.invalidateQueries({ queryKey: ["status"] });
      qc.invalidateQueries({ queryKey: ["tracked"] });
      qc.invalidateQueries({ queryKey: ["prices"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
      qc.invalidateQueries({ queryKey: ["trend"] });
      qc.invalidateQueries({ queryKey: ["portfolio"] });
      qc.invalidateQueries({ queryKey: ["ge_slots"] });
      qc.invalidateQueries({ queryKey: ["scanner"] });
      qc.invalidateQueries({ queryKey: ["movers"] });
      qc.invalidateQueries({ queryKey: ["recipes"] });
    };

    const onAlert = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        qc.invalidateQueries({ queryKey: ["alerts"] });
        qc.invalidateQueries({ queryKey: ["alert_events"] });
        if (soundRef.current) playAlertChime("alert");
        cbRef.current(data.title || "Price Alert", data.message || "", "alert");
      } catch {}
    };

    const onSlotReset = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        qc.invalidateQueries({ queryKey: ["ge_slots"] });
        qc.invalidateQueries({ queryKey: ["alert_events"] });
        if (soundRef.current) playAlertChime("slot");
        cbRef.current(data.title || "GE Slot Ready", data.message || "", "slot");
      } catch {}
    };

    es.onopen = () => setStatus("live");
    es.onerror = () => setStatus("offline");
    es.addEventListener("connected", onConnected);
    es.addEventListener("ping", onPing);
    es.addEventListener("cycle_complete", onCycle);
    es.addEventListener("alert_triggered", onAlert);
    es.addEventListener("slot_reset", onSlotReset);

    return () => {
      es.close();
    };
  }, [qc]);

  return status;
}
