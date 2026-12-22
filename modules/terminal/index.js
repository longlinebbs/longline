// The terminal in the browser. Telnet does not depend on it.
const SPEEDS = [['0', 'Full speed'], ['28800', '28.8k'], ['14400', '14.4k'], ['2400', '2400'], ['300', '300 baud']]; let api;
export default { guest: [],
  name: 'Browser terminal', version: '2.0', kind: 'service', sort: 13, descr: 'The text side of the board, inside the browser. Doors and text games need it.', web: 'client.js', views: ['terminal'],
  config: { link: [true, 'Show “Open the terminal” under the menu'], speed: ['0', 'Text speed for members who have not picked one', { options: SPEEDS }], idle_bar: [2, 'Seconds before the bar fades in fullscreen', { min: 1, max: 60 }] },
  init(a) { api = a; }, rpc: { info: () => ({ link: api.cfg('link'), speed: +api.cfg('speed'), fade: api.cfg('idle_bar') * 1000 }) }, shell: () => ({ link: api.cfg('link'), speed: +api.cfg('speed'), fade: api.cfg('idle_bar') * 1000 }),
};
