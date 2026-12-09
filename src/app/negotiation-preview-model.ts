import { parseTerms } from '../matching/model.ts';
import type { Order } from '../matching/model.ts';
import { verifyFit } from '../matching/search.ts';

export type PreviewTerms = { shop: number; minimum: number; samLimit: number; flexible: boolean };
export const initialTerms: PreviewTerms = { shop: 50, minimum: 1200, samLimit: 470, flexible: false };
export const previewFee = 10;
export function previewOrders(terms: PreviewTerms, change: { shop?: number; sam?: number; minimum?: number; replacement?: boolean } = {}): Order[] {
  const order = (id: string, name: string, give: Record<string, number>, need: Record<string, number>): Order => ({ id, actor: `sample-preview-${id}`, room: 'preview', name, ...parseTerms({ give: Object.entries(give).filter(([,n])=>n>0).map(([resource,quantity])=>({resource,quantity})), need: Object.entries(need).map(([resource,quantity])=>({resource,quantity})) }) });
  return [
    order('sam','Sam · ThinkPad wanted',{CKB:change.sam ?? 450},{thinkpad:1}),
    order('maya','Maya · Dell upgrade',{thinkpad:1,'usb-c dock':1,CKB:300},{dell:1}),
    order('ari','Ari · MacBook upgrade',{dell:1,CKB:400},{macbook:1}),
    order('jules','Jules · MacBook available',{macbook:1},{CKB:change.minimum ?? terms.minimum}),
    order('shop',change.replacement ? 'DockWorks · dock wanted' : 'Repair shop · dock wanted',{CKB:change.shop ?? terms.shop},{'usb-c dock':1}),
  ];
}
export function counteroffers(terms: PreviewTerms) {
  const gap = Math.max(0, terms.minimum + previewFee - 1150 - terms.shop);
  const options = [];
  if (gap === 0) options.push({id:'current',title:'Keep the current terms',detail:'Every minimum is covered. No contribution needs to change.',who:'No changes',delta:0,orders:previewOrders(terms)});
  const needed = terms.minimum + previewFee - 1150;
  if (gap > 0 && needed > 0 && needed <= 70) options.push({id:'provider',title:'Bring in DockWorks',detail:`DockWorks offers up to 70 CKB for the same dock. Only ${needed} CKB is needed.`,who:'Dock buyer changes',delta:gap,orders:previewOrders(terms,{shop:needed,replacement:true})});
  if (gap > 0 && 450 + gap <= terms.samLimit) options.push({id:'sam',title:'Ask Sam to close the gap',detail:`Sam contributes ${450 + gap} CKB, within the ${terms.samLimit} CKB limit in this example. Sam must approve.`,who:'Sam contributes more',delta:gap,orders:previewOrders(terms,{sam:450+gap})});
  if (gap > 0 && terms.flexible && terms.minimum - gap > 0) options.push({id:'minimum',title:'Ask Jules to revise his minimum',detail:`Jules receives ${terms.minimum-gap} CKB net. His original ${terms.minimum} CKB minimum changes only if he agrees.`,who:'Jules receives less',delta:-gap,orders:previewOrders(terms,{minimum:terms.minimum-gap})});
  return {gap,options:options.map(option=>({...option,fit:verifyFit(option.orders)})).filter(option=>option.fit !== null)};
}
export type PreviewQuote = { id: string; name: string; rate: number; spread: number; inventory: number; expiry: number };
// Illustrative whole CKB per DEMO USD. These are not exchange rates or real providers.
export const previewProviders: PreviewQuote[] = [
  {id:'nora',name:'Nora',rate:100,spread:20,inventory:20,expiry:180},
  {id:'kai',name:'Kai',rate:102,spread:10,inventory:100,expiry:240},
  {id:'remi',name:'Remi',rate:99,spread:15,inventory:5,expiry:120},
];
export function quoteAmounts(provider: PreviewQuote, receive: number) {
  const principal = provider.rate * receive;
  return {principal,spread:provider.spread,fee:previewFee,gross:principal+provider.spread+previewFee,net:principal+provider.spread,available:Number.isInteger(receive)&&receive>0&&receive<=provider.inventory};
}
