import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { generatePdfReport, type ReportPrediction } from "./utils/report";

type PredictionResponse = ReportPrediction & {
  summary: string;
};

const API_URL = "https://your-backend.onrender.com";
const asImageSource = (value: string) => (value.startsWith("data:image") ? value : `data:image/png;base64,${value}`);

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Unable to read image"));
    reader.readAsDataURL(file);
  });

function App() {
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState("No image selected");
  const [result, setResult] = useState<PredictionResponse | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const confidence = result ? Math.round(Math.min(1, Math.max(0, result.confidence)) * 100) : 0;
  const shapData = useMemo(
    () =>
      (result?.shap ?? []).slice(0, 8).map((item, index) => ({
        name: item.name ?? item.feature ?? `Region ${index + 1}`,
        importance: Number(item.importance.toFixed(4)),
      })),
    [result],
  );

  const analyzeFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please upload a valid image file.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setResult(null);
    setFileName(file.name);

    try {
      const dataUrl = await fileToDataUrl(file);
      setPreview(dataUrl);

      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(`${API_URL}/predict`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Prediction request failed");
      }

      const payload = (await response.json()) as PredictionResponse;
      setResult(payload);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not analyze this image.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setIsDragging(false);
      const file = event.dataTransfer.files?.[0];
      if (file) {
        void analyzeFile(file);
      }
    },
    [analyzeFile],
  );

  const downloadReport = useCallback(async () => {
    if (!preview || !result) {
      return;
    }
    await generatePdfReport({ sourceImage: preview, result });
  }, [preview, result]);

  return (
    <main className="min-h-screen overflow-hidden bg-[#070914] text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(41,211,178,0.22),transparent_34%),radial-gradient(circle_at_88%_12%,rgba(99,102,241,0.22),transparent_30%),linear-gradient(135deg,#070914_0%,#10162a_55%,#05060d_100%)]" />

      <section className="relative mx-auto grid min-h-screen w-full max-w-7xl gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[0.82fr_1.18fr] lg:items-center lg:px-10">
        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="space-y-8">
          <div className="space-y-4">
            <p className="text-sm font-semibold uppercase tracking-[0.42em] text-emerald-300">EDAS-AI</p>
            <div className="space-y-3">
              <h1 className="max-w-xl text-5xl font-semibold tracking-[-0.06em] text-white sm:text-6xl lg:text-7xl">
                Explainable Deepfake Analysis System
              </h1>
              <p className="max-w-lg text-base leading-7 text-slate-300 sm:text-lg">
                Upload an image for hybrid EfficientNet and Vision Transformer detection, then inspect Grad-CAM, SHAP, and LIME evidence in one downloadable report.
              </p>
            </div>
          </div>

          <motion.div
            onDragEnter={() => setIsDragging(true)}
            onDragLeave={() => setIsDragging(false)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
            animate={{ borderColor: isDragging ? "rgba(52, 211, 153, 0.95)" : "rgba(148, 163, 184, 0.28)" }}
            className="relative overflow-hidden rounded-[2rem] border border-dashed bg-white/[0.06] p-6 backdrop-blur-xl"
          >
            <motion.div
              className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300 to-transparent"
              animate={{ opacity: [0.25, 1, 0.25], x: ["-18%", "18%", "-18%"] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
            />
            <input
              ref={inputRef}
              className="hidden"
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  void analyzeFile(file);
                }
              }}
            />
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-lg font-semibold text-white">Drag and drop an image</p>
                <p className="mt-1 text-sm text-slate-400">PNG, JPG, JPEG, or WEBP. Analysis starts immediately.</p>
                <p className="mt-4 max-w-md text-sm text-slate-300">{fileName}</p>
              </div>
              <button
                onClick={() => inputRef.current?.click()}
                className="rounded-full bg-emerald-300 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-200 focus:outline-none focus:ring-2 focus:ring-emerald-200 focus:ring-offset-2 focus:ring-offset-slate-950"
                type="button"
              >
                Select image
              </button>
            </div>
          </motion.div>

          {error ? <p className="max-w-xl rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</p> : null}
        </motion.div>

        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, delay: 0.12 }} className="relative">
          <div className="absolute -inset-8 rounded-[3rem] bg-emerald-300/10 blur-3xl" />
          <div className="relative overflow-hidden rounded-[2.5rem] border border-white/10 bg-slate-950/72 p-4 shadow-2xl shadow-black/30 backdrop-blur-2xl sm:p-5">
            <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
              <section className="space-y-4">
                <div className="overflow-hidden rounded-[1.8rem] border border-white/10 bg-slate-900/80">
                  {preview ? (
                    <img className="h-80 w-full object-cover" src={preview} alt="Uploaded analysis target" />
                  ) : (
                    <div className="flex h-80 items-center justify-center bg-[linear-gradient(135deg,rgba(15,23,42,0.96),rgba(20,184,166,0.14))] p-8 text-center">
                      <div>
                        <div className="mx-auto mb-5 h-24 w-24 rounded-full border border-emerald-300/40 bg-emerald-300/10" />
                        <p className="text-sm uppercase tracking-[0.3em] text-slate-400">Awaiting image</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-[1.8rem] border border-white/10 bg-white/[0.05] p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm text-slate-400">Prediction</p>
                      <AnimatePresence mode="wait">
                        <motion.p
                          key={result?.prediction ?? "pending"}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          className={`mt-2 text-4xl font-semibold tracking-[-0.04em] ${result?.prediction === "FAKE" ? "text-rose-300" : "text-emerald-300"}`}
                        >
                          {isLoading ? "Analyzing" : result?.prediction ?? "Ready"}
                        </motion.p>
                      </AnimatePresence>
                    </div>
                    {result ? (
                      <button
                        className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-white transition hover:border-emerald-300/60 hover:text-emerald-200"
                        onClick={() => void downloadReport()}
                        type="button"
                      >
                        Download PDF
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      className={`h-full rounded-full ${result?.prediction === "FAKE" ? "bg-rose-400" : "bg-emerald-300"}`}
                      initial={false}
                      animate={{ width: `${isLoading ? 46 : confidence}%` }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                    />
                  </div>
                  <p className="mt-3 text-sm text-slate-400">Confidence {isLoading ? "calculating" : result ? `${confidence}%` : "waiting for upload"}</p>
                </div>
              </section>

              <section className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <ExplanationImage title="Grad-CAM" src={result?.gradcam} loading={isLoading} />
                  <ExplanationImage title="LIME" src={result?.lime} loading={isLoading} />
                </div>

                <div className="rounded-[1.8rem] border border-white/10 bg-white/[0.05] p-5">
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm text-slate-400">SHAP</p>
                      <h2 className="text-xl font-semibold text-white">Feature importance</h2>
                    </div>
                    <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-slate-300">Top regions</span>
                  </div>
                  <div className="h-64">
                    {shapData.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={shapData} layout="vertical" margin={{ left: 8, right: 12, top: 4, bottom: 4 }}>
                          <CartesianGrid stroke="rgba(148,163,184,0.12)" horizontal={false} />
                          <XAxis dataKey="importance" type="number" hide />
                          <YAxis dataKey="name" type="category" width={82} tick={{ fill: "#cbd5e1", fontSize: 12 }} axisLine={false} tickLine={false} />
                          <Tooltip
                            cursor={{ fill: "rgba(255,255,255,0.04)" }}
                            contentStyle={{ background: "#0f172a", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 14, color: "#fff" }}
                          />
                          <Bar dataKey="importance" fill="#34d399" radius={[0, 10, 10, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex h-full items-center justify-center rounded-3xl bg-slate-900/70 text-center text-sm text-slate-400">
                        SHAP bars appear after prediction.
                      </div>
                    )}
                  </div>
                </div>

                {result?.summary ? <p className="text-sm leading-6 text-slate-300">{result.summary}</p> : null}
              </section>
            </div>
          </div>
        </motion.div>
      </section>
    </main>
  );
}

function ExplanationImage({ title, src, loading }: { title: string; src?: string; loading: boolean }) {
  return (
    <div className="overflow-hidden rounded-[1.8rem] border border-white/10 bg-white/[0.05]">
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-sm font-medium text-white">{title}</p>
        {loading ? <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" /> : null}
      </div>
      {src ? (
        <motion.img
          key={src.slice(0, 24)}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55 }}
          className="h-44 w-full object-cover"
          src={asImageSource(src)}
          alt={`${title} explanation`}
        />
      ) : (
        <div className="flex h-44 items-center justify-center bg-slate-900/70 text-sm text-slate-500">Waiting</div>
      )}
    </div>
  );
}

export default App;
