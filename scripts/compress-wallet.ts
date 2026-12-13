import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { brotliCompress, constants } from "node:zlib";
import { promisify } from "node:util";

const compress = promisify(brotliCompress);
const assets = "dist/assets";
for (const name of await readdir(assets)) {
  if (!name.endsWith(".js")) continue;
  const file = join(assets, name),
    bytes = await readFile(file);
  if (bytes.length < 1024 * 1024) continue;
  const packed = await compress(bytes, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 5 },
  });
  await writeFile(file + ".br", packed);
  console.log(
    name + " wallet download: " + (packed.length / 1048576).toFixed(1) + " MiB",
  );
}
