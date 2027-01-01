// 画面の向き。スマホを縦に持っているときは、ページごと右へ90度回して、いつも横長で見せる（iPhone では向きを固定できないため）。
// 大きさと指の位置は、innerWidth や clientX をそのまま使わず、ここを通す。CSS では vw・vh のかわりに --vw・--vh を使う
export const view = { w: 0, h: 0, turned: false };
export function measure(touch) { const W = innerWidth, H = innerHeight, was = view.turned; view.turned = !!touch && H > W; view.w = view.turned ? H : W; view.h = view.turned ? W : H; document.documentElement.classList.toggle('turned', view.turned); return view.turned !== was; }
export const pointAt = (e) => (view.turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
