import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/spectral/latin-400.css';
import '../design/tokens.css';
import '../design/scrollbars.css';
import { FeedbackHost } from './Feedback';
import { Application } from './Application';
import { DesignLibrary } from './DesignLibrary';
import { CompactPreview } from './CompactPreview';
import { PreviewStudio } from './PreviewStudio';
import { Landing } from './Landing';
import { NegotiationPreview } from './NegotiationPreview';
const WalletPage = React.lazy(() => import("./PersonalWallet"));
const OrderWallet = React.lazy(() => import("./HeldCurrencyOrderWallet"));
const FundingPage = React.lazy(() => import("./WalletFunding"));
function Site() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    let previousPath = location.hash.split('?')[0];
    const navigate = () => { const nextPath = location.hash.split('?')[0]; setHash(location.hash); if (nextPath !== previousPath) window.scrollTo(0, 0); previousPath = nextPath; };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  if (location.pathname === "/wallet" || location.pathname === "/fund-wallet") return <React.Suspense fallback={<main className="payment-wallet"><p role="status">Opening your payment wallet…</p></main>}>{location.pathname === "/wallet" ? <WalletPage OrderWallet={OrderWallet}/> : <FundingPage/>}</React.Suspense>;
  return hash.startsWith('#preview-negotiation') ? <NegotiationPreview /> : hash.startsWith('#preview-archive') ? <PreviewStudio /> : hash.startsWith('#preview') ? <CompactPreview signature={!hash.startsWith('#preview-compact')} /> : hash === '#design' ? <DesignLibrary /> : hash === '#landing-archive' ? <Landing /> : <Application hash={hash} />;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Site /><FeedbackHost /></React.StrictMode>);
