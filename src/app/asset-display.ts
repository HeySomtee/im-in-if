import type { FiberAsset } from "../payments/assets";
import { humanUnits } from "../market/units";
let assets: FiberAsset[] = [];
export function configureAssetDisplay(values: FiberAsset[]) {
  assets = values;
}
export function knownAssets() {
  return assets;
}
export function knownAsset(value: string) {
  return assets.find(
    (a) =>
      a.resource === value.trim().toLowerCase() ||
      a.symbol.toLowerCase() === value.trim().toLowerCase(),
  );
}
export function assetAmount(quantity: number | string, asset: FiberAsset) {
  return humanUnits(String(quantity), asset.decimals) + " " + asset.label;
}
export function shortAssetAmount(quantity: number | string, asset: FiberAsset) {
  return humanUnits(String(quantity), asset.decimals) + " " + (asset.symbol === "CWBTC" ? "cWBTC" : asset.symbol);
}
export function resourceAmount(resource: string, quantity: number) {
  const asset = assets.find(a=>a.resource===resource);
  return asset ? assetAmount(quantity, asset) : null;
}
