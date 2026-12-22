"use client";

import { useEffect, useState } from "react";
import { Button, Card, DemoTag, ErrorText, Field, Input, PageHeader, Select, StatusBadge, Toggle } from "@/components/dashboard/ui";
import { listVoices, onVoicesChanged, pickVoice, speechSupported } from "@/components/dashboard/voice/speech";
import { BRIDGE_STATUS, LOG_STATUS } from "@/components/dashboard/voice/status";
import { useVoice } from "@/components/dashboard/voice/VoiceProvider";

const SAMPLE = "Chào mọi người, đây là giọng đọc bình luận.";

export default function ChatVoicePage() {
  const { controller, state } = useVoice();
  const { settings: s, reading, bridge, log } = state;
  // null until the browser has been asked (voices only exist on the client and load late).
  const [voices, setVoices] = useState<SpeechSynthesisVoice[] | null>(null);

  useEffect(() => {
    const refresh = () => setVoices(listVoices());
    const off = onVoicesChanged(refresh);
    const t = setTimeout(refresh, 300);
    return () => {
      off();
      clearTimeout(t);
    };
  }, []);

  const voice = voices ? pickVoice(voices, s.voiceURI) : null;
  const bridgeStatus = BRIDGE_STATUS[bridge];

  return (
    <>
      <PageHeader
        title="Giọng đọc bình luận"
        subtitle="Đọc to bình luận của người xem bằng giọng nói có sẵn trong trình duyệt. Mở trang này trên chính máy đang live và giữ tab mở; bạn vẫn chuyển sang mục khác của Dashboard được."
        actions={
          <>
            <Button variant="outline" onClick={() => controller.test(SAMPLE)} disabled={!voice}>
              Đọc thử
            </Button>
            {reading && (
              <Button variant="outline" onClick={() => controller.skip()}>
                Bỏ qua câu này
              </Button>
            )}
            <Button
              data-testid="voice-toggle"
              variant={reading ? "danger" : "primary"}
              disabled={!reading && !voice}
              onClick={() => (reading ? controller.stopReading() : void controller.startReading())}
            >
              {reading ? "Dừng đọc" : "Bắt đầu đọc"}
            </Button>
          </>
        }
      />

      <div className="mb-4 space-y-2">
        {voices && !voice && (
          <ErrorText>
            {speechSupported()
              ? "Trình duyệt này chưa có giọng tiếng Việt. Hãy mở trang bằng Microsoft Edge để dùng giọng HoaiMy hoặc NamMinh, hoặc chọn một giọng khác bên dưới."
              : "Trình duyệt này không hỗ trợ giọng đọc. Hãy mở trang bằng Microsoft Edge."}
          </ErrorText>
        )}
        {state.busyElsewhere && (
          <ErrorText>
            {state.busyElsewhere === "voice" ? "Giọng đọc" : "Kết nối TikFinity"} đang chạy ở một tab khác. Hãy dừng ở tab đó trước để bình luận không bị đọc hai lần.
          </ErrorText>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Card title="Nguồn bình luận thật" actions={<span data-testid="bridge-status"><StatusBadge tone={bridgeStatus.tone} pulse={bridge === "retrying"}>{bridgeStatus.label}</StatusBadge></span>}>
            <p className="text-sm text-muted">
              Bình luận TikTok LIVE được lấy từ ứng dụng TikFinity Desktop (Windows) chạy trên cùng máy này. TikFinity là phần mềm của bên thứ ba, không phải của TikTok. Trang này không hỏi mật khẩu hay cookie TikTok.
            </p>
            <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-text">
              <li>
                Cài và mở{" "}
                <a className="text-cyan hover:underline" href="https://tikfinity.zerody.one/" target="_blank" rel="noreferrer">
                  TikFinity Desktop
                </a>
                , nhập tên kênh TikTok của bạn.
              </li>
              <li>Bắt đầu phiên LIVE và chờ TikFinity báo đã kết nối.</li>
              <li>Bấm Kết nối TikFinity. Nếu trình duyệt hỏi quyền truy cập thiết bị hoặc mạng nội bộ, chọn Cho phép.</li>
            </ol>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <Button
                data-testid="bridge-toggle"
                variant={bridge === "off" ? "primary" : "danger"}
                onClick={() => (bridge === "off" ? void controller.startBridge() : controller.stopBridge())}
              >
                {bridge === "off" ? "Kết nối TikFinity" : "Ngắt kết nối"}
              </Button>
              <div className="w-32">
                <Field label="Cổng">
                  <Input
                    key={s.tikfinityPort}
                    data-testid="bridge-port"
                    type="number"
                    min={1024}
                    max={65535}
                    defaultValue={s.tikfinityPort}
                    disabled={bridge !== "off" || !state.loaded}
                    onBlur={(e) => {
                      const port = e.target.valueAsNumber;
                      if (Number.isInteger(port) && port >= 1024 && port <= 65535) controller.update({ tikfinityPort: port });
                      else e.target.value = String(s.tikfinityPort);
                    }}
                  />
                </Field>
              </div>
            </div>
            <div className="mt-3">
              <ErrorText>{state.bridgeError}</ErrorText>
            </div>
          </Card>

          <Card
            title="Giọng và cách đọc"
            actions={<span data-testid="voice-save" className="text-xs text-muted">{{ idle: "", saving: "Đang lưu…", saved: "Đã lưu", error: "Chưa lưu được" }[state.save]}</span>}
          >
            <fieldset disabled={!state.loaded} className="space-y-4">
              <Field label="Giọng">
                <Select value={voice?.voiceURI ?? ""} onChange={(e) => controller.update({ voiceURI: e.target.value })}>
                  {!voice && <option value="">Chọn giọng</option>}
                  {(voices ?? []).map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Slider label="Tốc độ" value={s.rate} min={0.5} max={2} step={0.1} onChange={(rate) => controller.update({ rate })} />
                <Slider label="Cao độ" value={s.pitch} min={0.5} max={1.5} step={0.1} onChange={(pitch) => controller.update({ pitch })} />
                <Slider label="Âm lượng" value={s.volume} min={0} max={1} step={0.05} onChange={(volume) => controller.update({ volume })} />
              </div>
              <Toggle checked={s.readName} onChange={(readName) => controller.update({ readName })} label="Đọc tên người bình luận" />
              <Toggle checked={s.expandAbbreviations} onChange={(expandAbbreviations) => controller.update({ expandAbbreviations })} label="Đọc đủ chữ viết tắt (ko thành không, đc thành được)" />
              <Toggle checked={s.readDemo} onChange={(readDemo) => controller.update({ readDemo })} label="Đọc cả bình luận Demo (nên tắt khi live thật)" />
            </fieldset>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Bình luận gần đây">
            {log.length === 0 ? (
              <p className="text-sm text-muted">
                {reading ? "Đang chờ bình luận. Bạn có thể gửi thử ở mục Event Simulator." : "Bấm Bắt đầu đọc để nghe bình luận mới."}
              </p>
            ) : (
              <ul data-testid="voice-log" className="max-h-[420px] space-y-1 overflow-y-auto">
                {log.map((l) => (
                  <li key={l.id} className="flex items-start gap-3 rounded-xl px-2 py-2 text-sm hover:bg-white/[0.03]">
                    <div className="min-w-0 flex-1 break-words">
                      <span className="font-semibold text-text">{l.name}</span> <span className="text-muted">{l.message}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {l.isDemo && <DemoTag />}
                      <StatusBadge tone={LOG_STATUS[l.status].tone}>{LOG_STATUS[l.status].label}</StatusBadge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Bộ lọc">
            <fieldset disabled={!state.loaded} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Slider label="Độ dài tối đa" value={s.maxLength} min={20} max={200} step={10} onChange={(maxLength) => controller.update({ maxLength })} />
                <Slider label="Số câu chờ" value={s.maxQueue} min={1} max={30} step={1} onChange={(maxQueue) => controller.update({ maxQueue })} />
                <Slider label="Giãn cách mỗi người (giây)" value={s.userCooldownSec} min={0} max={120} step={5} onChange={(userCooldownSec) => controller.update({ userCooldownSec })} />
              </div>
              <WordsField label="Từ bị chặn" hint="Cách nhau bằng dấu phẩy. Bình luận chứa các từ này sẽ không được đọc." value={s.blockedWords} onChange={(blockedWords) => controller.update({ blockedWords })} />
              <WordsField label="Người bị chặn" hint="Nhập @tên kênh, cách nhau bằng dấu phẩy." value={s.blockedUsers} onChange={(blockedUsers) => controller.update({ blockedUsers })} />
            </fieldset>
          </Card>

          <Card title="Để người xem cùng nghe">
            <p className="text-sm text-muted">
              Giọng đọc phát ra loa của máy này. Trong TikTok LIVE Studio, hãy bật thu âm thanh máy tính, hoặc chọn thu riêng âm thanh của trình duyệt trong phần cài đặt âm thanh. Nên đeo tai nghe để micro không thu lại giọng đọc.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <Field label={`${label}: ${value}`}>
      <input type="range" className="w-full accent-cyan" min={min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.valueAsNumber)} />
    </Field>
  );
}

function WordsField({ label, hint, value, onChange }: { label: string; hint: string; value: string[]; onChange: (v: string[]) => void }) {
  const joined = value.join(", ");
  return (
    <Field label={label} hint={hint}>
      <textarea
        key={joined}
        rows={3}
        defaultValue={joined}
        onBlur={(e) => {
          const words = [...new Set(e.target.value.split(/[,\n]/).map((w) => w.trim().slice(0, 40).trim()).filter(Boolean))].slice(0, 200);
          if (words.join(", ") !== joined) onChange(words);
        }}
        className="w-full rounded-xl border border-line bg-bg/60 px-3 py-2 text-sm text-text outline-none transition focus:border-cyan/60"
      />
    </Field>
  );
}
