// Registry: look up other members.
import * as reg from './service.js';
import { registry } from './screen.js';

export default {
  name: 'Registry', version: '2.0', kind: 'service', sort: 7, descr: 'A directory of members and what they say about themselves.', web: 'client.js', views: ['registry'], rpc: reg.rpc, terminal: registry, search: (l, q) => reg.registry(l, { q }).rows.slice(0, 20), hits: rows => ({ title: 'Members', rows: rows.map(u => ({ t: u.name, by: u.location ? `in ${u.location}` : '', open: u.name })) }),
  config: {
    fields: ['location=Location\noccupation=Occupation\ninterests=Interests\nsoftware=Computer and software\nwebsite=Website\nabout+=About me', 'What members are asked about themselves', { type: 'lines', hint: 'One a line: name=Label. Put a + after the name for one that may run to several lines. Keep the names as they are, or answers already given will not show.', check: v => { const f = v.split('\n').filter(x => x.trim()), p = reg.parse(v); return !p.length || p.length !== f.length || new Set(p.map(x => x[0])).size !== f.length ? 'Write each entry as name=Label, with a different small-letter name on every line.' : ''; } }],
    last_call: [true, 'Show when members last visited', { hint: 'Operators always see it.' }], per_page: [50, 'Members on a page', { min: 10, max: 200 }],
  },
};
