import { knownAssets, resourceAmount } from "../app/asset-display";
import { CKB_RESOURCE, SHANNONS_PER_CKB } from "../matching/fee";
import { useState } from 'react';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import type { Lot } from '../matching/model';
import { ExchangeIdentity } from '../app/ExchangeIdentity';
import { OpeningSequence } from '../app/OpeningSequence';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import './system.css';

export function Action({ primary = false, danger = false, className = '', ...props }: ComponentPropsWithRef<'button'> & { primary?: boolean; danger?: boolean }) {
  const tone = danger ? ' ui-danger' : primary ? ' ui-primary' : '';
  return <button type="button" className={`ui-action${tone} ${className}`} {...props} />;
}
export function GlassPanel({ children, label }: { children: ReactNode; label: string }) {
  return <div className="cp-inspector-frame"><aside className="cp-inspector ps-specular" aria-label={label}>{children}</aside></div>;
}
export function amount(lot: Lot) {
  const registered=resourceAmount(lot.resource,lot.quantity);
  if(registered && lot.resource!==CKB_RESOURCE)return registered;
  return lot.resource === CKB_RESOURCE ? `${(lot.quantity / SHANNONS_PER_CKB).toLocaleString('en-US', { maximumFractionDigits: 8 })} CKB` : lot.resource === 'usd cent' ? `$${(lot.quantity / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${lot.quantity.toLocaleString()} ${lot.resource}`;
}
export function LotAmount({ lot }: { lot: Lot }) {
  const asset = knownAssets().find(candidate => candidate.resource === lot.resource);
  const symbol = asset?.symbol ?? (lot.resource === CKB_RESOURCE ? 'CKB' : undefined);
  if (!symbol) return <>{amount(lot)}</>;
  const formatted = amount(lot);
  const suffix = asset && lot.resource !== CKB_RESOURCE ? asset.label : symbol;
  return <span className="ui-currency"><span>{formatted.slice(0, -suffix.length)}<b>{symbol}</b></span><small>Currency</small></span>;
}
export function Lots({ items }: { items: Lot[] }) {
  return <span className="ui-lots">{items.map(lot => <span key={lot.resource}><LotAmount lot={lot}/></span>)}</span>;
}
export function WorkspaceShell({ children, controls, navigation, brandHref, product = false, library = false, ready = true, fitValid = false, fitKnown = true, proposalKey = 'library' }: { children: ReactNode; controls?: ReactNode; navigation?: ReactNode; brandHref?: string; product?: boolean; library?: boolean; ready?: boolean; fitValid?: boolean; fitKnown?: boolean; proposalKey?: string }) {
  const [replay, setReplay] = useState(0);
  return <div className={`compact-preview cp-signature live-workspace${product ? ' product-shell' : ''}${fitValid ? ' is-fit' : ''}`}>
    {ready && <OpeningSequence autoplay={!product} replayToken={replay} targetSelector=".live-workspace .identity-target" fitValid={fitValid} fitKnown={fitKnown} proposalKey={proposalKey} />}
    <header className="cp-header">
      {brandHref ? <a className="cp-identity-replay" href={brandHref} aria-label="I’m In If home"><ExchangeIdentity className="identity-target" /></a> : <button className="cp-identity-replay" title="Replay opening" aria-label="I’m In If — replay opening" onClick={() => setReplay(n => n + 1)}><ExchangeIdentity className="identity-target" /></button>}
      <nav aria-label="Workspace">{navigation ?? <a href="#board" aria-current={!library ? 'page' : undefined}>Exchange</a>}{controls ?? (!navigation && <a href="#design" aria-current={library ? 'page' : undefined}>Design library</a>)}</nav>
      <div className="cp-header-end">{product ? <span className="product-network"><i aria-hidden="true"/>CKB Testnet</span> : <><button className="cp-replay-header" onClick={() => setReplay(n => n + 1)}>Replay opening</button><span className="cp-preview-label">Design reference</span></>}</div>
    </header>
    {children}
  </div>;
}
