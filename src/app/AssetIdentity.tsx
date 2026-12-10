import type { FiberAsset } from "../payments/assets";
export function AssetIdentity({ asset }: { asset: FiberAsset }) {
  return (
    <details className="currency-asset">
      <summary>
        {asset.label} · {asset.network}
      </summary>
      <dl>
        <div>
          <dt>Precision</dt>
          <dd>{asset.decimals} decimal places</dd>
        </div>
        {asset.typeScript ? (
          <>
            <div>
              <dt>Code hash</dt>
              <dd>{asset.typeScript.code_hash}</dd>
            </div>
            <div>
              <dt>Hash type</dt>
              <dd>{asset.typeScript.hash_type}</dd>
            </div>
            <div>
              <dt>Arguments</dt>
              <dd>{asset.typeScript.args}</dd>
            </div>
          </>
        ) : (
          <div>
            <dt>Asset</dt>
            <dd>Native CKB</dd>
          </div>
        )}
        <div>
          <dt>Asset reference</dt>
          <dd>
            <a href={asset.source} target="_blank" rel="noreferrer">
              Open source reference
            </a>
          </dd>
        </div>
      </dl>
    </details>
  );
}
