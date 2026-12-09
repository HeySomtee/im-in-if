import { parseTerms } from '../matching/model.ts';
import type { Order } from '../matching/model.ts';

function example(id: string, room: string, name: string, give: Record<string, number>, need: Record<string, number>): Order {
  const lots = (values: Record<string, number>) => Object.entries(values).map(([resource, quantity]) => ({resource, quantity}));
  return {id: `example-${id}`, actor: `sample-example-${id}`, room, name, ...parseTerms({give: lots(give), need: lots(need)})};
}
export const preparedOffers = [
  example('sam', 'exchange', 'Sam · ThinkPad wanted', {CKB:450}, {thinkpad:1}),
  example('maya', 'exchange', 'Maya · Dell upgrade', {thinkpad:1, 'usb-c dock':1, CKB:300}, {dell:1}),
  example('ari', 'exchange', 'Ari · MacBook upgrade', {dell:1, CKB:400}, {macbook:1}),
  example('jules', 'exchange', 'Jules · MacBook available', {macbook:1}, {CKB:1200}),
  example('shop', 'exchange', 'Repair shop · spare dock', {CKB:60}, {'usb-c dock':1}),
  example('venue', 'concert', 'Venue · 40-seat threshold', {'sat hall seat':40}, {'sat hall admission credit':40}),
  example('club', 'concert', 'Fan club · 32 admissions', {'sat hall admission credit':32}, {'sat hall seat':32}),
  example('friends', 'concert', 'Friends · final 8 admissions', {'sat hall admission credit':8}, {'sat hall seat':8}),
];
export const preparedRooms: Record<string, {initialProposal: string[]; contribution: string; explanation: string}> = {
  exchange: {initialProposal:['sam','maya','ari','jules'].map(id => `example-${id}`), contribution:'example-shop', explanation:'Link the repair shop to close the 60 CKB gap.'},
  concert: {initialProposal:['venue','club'].map(id => `example-${id}`), contribution:'example-friends', explanation:'Link the final group to reach 40 admissions.'},
};
export const isExample = (order: Order) => order.actor.startsWith('sample-');
