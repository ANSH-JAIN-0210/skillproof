import { existsSync, mkdirSync, writeFileSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
export const revision = "751bff37182d3f1213fa05d7196b954e230abad9";
const root = join(homedir(), ".cache", "engineering-tools", revision);
const parts = [
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/model_quantized.onnx",
];
export async function prepare() {
  for (const part of parts) {
    const file = join(root, part);
    mkdirSync(dirname(file), { recursive: true });
    if (existsSync(file)) continue;
    const res = await fetch(
      "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/" +
        revision +
        "/" +
        part,
      { signal: AbortSignal.timeout(120000) },
    );
    if (!res.ok) throw Error("Model download failed " + res.status);
    const temp = file + "." + process.pid;
    writeFileSync(temp, Buffer.from(await res.arrayBuffer()), { flag: "wx" });
    renameSync(temp, file);
  }
  return { revision, dimensions: (await vectors(["verify"]))![0].length };
}
export async function vectors(
  texts: string[],
  dir = root,
): Promise<number[][] | null> {
  if (!parts.every((p) => existsSync(join(dir, p)))) return null;
  const { env, pipeline } = await import("@huggingface/transformers");
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = dirname(dir);
  const model = await pipeline(
    "feature-extraction",
    dir.split(/[\\/]/).at(-1)!,
    { dtype: "q8", local_files_only: true },
  );
  try {
    const data: number[][] = [];
    for (const t of texts)
      data.push(
        (await model(t, { pooling: "mean", normalize: true })).tolist()[0],
      );
    return data;
  } finally {
    await model.dispose();
  }
}
