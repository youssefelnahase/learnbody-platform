import { AwsClient } from "aws4fetch";
import { getEnv } from "@/lib/env";

function getR2Config() {
  const endpoint = getEnv("R2_ENDPOINT").replace(/\/+$/, "");
  const accessKeyId = getEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = getEnv("R2_SECRET_ACCESS_KEY");
  const bucketName = getEnv("R2_BUCKET_NAME") || "learnbody-videos";

  if (!endpoint || !accessKeyId || !secretAccessKey) {
    throw new Error("Missing Cloudflare R2 credentials (R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)");
  }

  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: "s3",
    region: "auto",
  });

  return { endpoint, bucketName, client };
}

function buildObjectUrl(endpoint: string, bucketName: string, key: string): string {
  const cleanKey = key.replace(/^\/+/, "");
  const encodedKey = cleanKey
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${endpoint}/${bucketName}/${encodedKey}`;
}

export async function signR2GetUrl(
  key: string,
  expiresInSeconds = 900,
  downloadFilename?: string
): Promise<string> {
  const { endpoint, bucketName, client } = getR2Config();
  const url = new URL(buildObjectUrl(endpoint, bucketName, key));
  url.searchParams.set("X-Amz-Expires", String(expiresInSeconds));

  if (downloadFilename) {
    url.searchParams.set(
      "response-content-disposition",
      `attachment; filename="${downloadFilename.replace(/"/g, "")}"`
    );
  }

  const signed = await client.sign(url.toString(), {
    method: "GET",
    aws: { signQuery: true },
  });

  return signed.url;
}

export async function signR2PutUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 600
): Promise<string> {
  const { endpoint, bucketName, client } = getR2Config();
  const url = new URL(buildObjectUrl(endpoint, bucketName, key));
  url.searchParams.set("X-Amz-Expires", String(expiresInSeconds));

  const signed = await client.sign(url.toString(), {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
    },
    aws: { signQuery: true },
  });

  return signed.url;
}

export async function putR2Object(
  key: string,
  body: ArrayBuffer | Uint8Array | Blob | string,
  contentType: string
): Promise<void> {
  const { endpoint, bucketName, client } = getR2Config();
  const url = buildObjectUrl(endpoint, bucketName, key);

  const response = await client.fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
    },
    body: body instanceof Uint8Array ? new Uint8Array(body) : body,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`R2 upload failed (${response.status}): ${errText}`);
  }
}

export async function getR2ObjectBytes(key: string): Promise<Uint8Array> {
  const { endpoint, bucketName, client } = getR2Config();
  const url = buildObjectUrl(endpoint, bucketName, key);

  const response = await client.fetch(url, { method: "GET" });
  if (!response.ok) {
    throw new Error(`R2 download failed (${response.status})`);
  }

  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

export async function deleteR2Object(key: string): Promise<void> {
  const { endpoint, bucketName, client } = getR2Config();
  const url = buildObjectUrl(endpoint, bucketName, key);

  const response = await client.fetch(url, { method: "DELETE" });
  if (!response.ok && response.status !== 404) {
    const errText = await response.text().catch(() => "");
    throw new Error(`R2 delete failed (${response.status}): ${errText}`);
  }
}

export async function listR2Objects(prefix = ""): Promise<Array<{ key: string; size: number; lastModified: string }>> {
  const { endpoint, bucketName, client } = getR2Config();
  const url = new URL(`${endpoint}/${bucketName}`);
  url.searchParams.set("list-type", "2");
  if (prefix) {
    url.searchParams.set("prefix", prefix);
  }

  const response = await client.fetch(url.toString(), { method: "GET" });
  if (!response.ok) {
    throw new Error(`R2 list failed (${response.status})`);
  }

  const xml = await response.text();
  const contents: Array<{ key: string; size: number; lastModified: string }> = [];
  const itemMatches = xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g);
  for (const match of itemMatches) {
    const block = match[1];
    const key = block.match(/<Key>([\s\S]*?)<\/Key>/)?.[1] ?? "";
    const size = Number(block.match(/<Size>(\d+)<\/Size>/)?.[1] ?? 0);
    const lastModified = block.match(/<LastModified>([\s\S]*?)<\/LastModified>/)?.[1] ?? "";
    if (key) {
      contents.push({ key, size, lastModified });
    }
  }
  return contents;
}
