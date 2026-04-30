import jsPDF from "jspdf";

export type ReportShapFeature = {
  name?: string;
  feature?: string;
  importance: number;
};

export type ReportPrediction = {
  prediction: "REAL" | "FAKE";
  confidence: number;
  gradcam: string;
  lime: string;
  shap: ReportShapFeature[];
  summary?: string;
  model_status?: string;
};

type ReportInput = {
  sourceImage: string;
  result: ReportPrediction;
};

const asImageSource = (value: string) => (value.startsWith("data:image") ? value : `data:image/png;base64,${value}`);

const toPngDataUrl = (source: string) =>
  new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Could not prepare report canvas"));
        return;
      }
      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => reject(new Error("Could not load report image"));
    image.src = asImageSource(source);
  });

const getImageSize = (source: string) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height });
    image.onerror = () => reject(new Error("Could not read report image size"));
    image.src = source;
  });

const addImageBlock = async (doc: jsPDF, title: string, source: string, x: number, y: number, width: number, height: number) => {
  const png = await toPngDataUrl(source);
  const size = await getImageSize(png);
  const ratio = Math.min(width / size.width, height / size.height);
  const drawWidth = size.width * ratio;
  const drawHeight = size.height * ratio;
  const drawX = x + (width - drawWidth) / 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(title, x, y);
  doc.addImage(png, "PNG", drawX, y + 4, drawWidth, drawHeight);
};

const addShapChart = (doc: jsPDF, features: ReportShapFeature[], x: number, y: number, width: number) => {
  const rows = features.slice(0, 8);
  const max = Math.max(...rows.map((item) => Number(item.importance) || 0), 0.0001);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("SHAP Feature Importance", x, y);

  rows.forEach((item, index) => {
    const label = item.name ?? item.feature ?? `Region ${index + 1}`;
    const value = Math.max(0, Number(item.importance) || 0);
    const barWidth = (value / max) * (width - 62);
    const rowY = y + 10 + index * 8;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(label.slice(0, 24), x, rowY);
    doc.setFillColor(32, 207, 164);
    doc.roundedRect(x + 45, rowY - 4, barWidth, 4, 1, 1, "F");
    doc.setTextColor(75, 85, 99);
    doc.text(value.toFixed(3), x + width - 14, rowY);
    doc.setTextColor(17, 24, 39);
  });
};

export async function generatePdfReport({ sourceImage, result }: ReportInput) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const confidence = Math.round(Math.min(1, Math.max(0, result.confidence)) * 100);
  const generatedAt = new Date().toLocaleString();

  doc.setFillColor(8, 12, 28);
  doc.rect(0, 0, 210, 42, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("EDAS-AI", 14, 18);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("Explainable Deepfake Analysis System", 14, 27);
  doc.text(`Generated: ${generatedAt}`, 14, 34);

  doc.setTextColor(17, 24, 39);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(`Prediction: ${result.prediction}`, 14, 56);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(`Confidence: ${confidence}%`, 14, 65);
  doc.text(`Model mode: ${result.model_status ?? "trained"}`, 14, 72);

  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, 78, 82, 6, 2, 2);
  doc.setFillColor(result.prediction === "FAKE" ? 244 : 32, result.prediction === "FAKE" ? 63 : 207, result.prediction === "FAKE" ? 94 : 164);
  doc.roundedRect(14, 78, (82 * confidence) / 100, 6, 2, 2, "F");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const summary = doc.splitTextToSize(
    result.summary ?? "The report combines model confidence with Grad-CAM, SHAP, and LIME explanations for forensic review.",
    180,
  );
  doc.text(summary, 14, 96);

  await addImageBlock(doc, "Uploaded Image", sourceImage, 14, 114, 82, 58);
  await addImageBlock(doc, "Grad-CAM Heatmap", result.gradcam, 113, 114, 82, 58);
  await addImageBlock(doc, "LIME Explanation", result.lime, 14, 188, 82, 58);
  addShapChart(doc, result.shap, 113, 190, 82);

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("EDAS-AI report is intended for assisted analysis and should be reviewed with source context.", 14, 282);

  doc.save(`edas-ai-report-${Date.now()}.pdf`);
}