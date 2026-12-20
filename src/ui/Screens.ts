import type { ClueDef } from '../story/types';

const root = () => document.getElementById('screen')!;

function button(label: string, primary = false) {
  const b = document.createElement('button');
  b.className = primary ? 'scr-btn primary' : 'scr-btn';
  b.textContent = label;
  return b;
}

function open(cls: string, html: string) {
  const el = root();
  el.className = cls;
  el.innerHTML = html;
  el.hidden = false;
  document.body.classList.add('screen-open');
  return el;
}

function close() {
  const el = root();
  el.hidden = true;
  el.replaceChildren();
  document.body.classList.remove('screen-open');
}

/** 제목 화면과 1장 끝 화면. HUD 위 전체 화면 패널. */
export const Screens = {
  title(hasSave: boolean): Promise<'continue' | 'new'> {
    return new Promise((resolve) => {
      const el = open(
        'title',
        `<div class="scr-panel"><div class="scr-kicker">LAST DELIVERY</div><h1>마지막 배송</h1><div class="scr-actions"></div></div>` +
          `<div class="scr-version">v${__APP_VERSION__}</div>`,
      );
      const actions = el.querySelector('.scr-actions')!;
      const done = (v: 'continue' | 'new') => {
        close();
        resolve(v);
      };
      const main = () => {
        actions.replaceChildren();
        if (!hasSave) {
          const start = button('시작', true);
          start.onclick = () => done('new');
          actions.append(start);
          return;
        }
        const cont = button('이어하기', true);
        cont.onclick = () => done('continue');
        const fresh = button('새로 시작');
        fresh.onclick = confirm;
        actions.append(cont, fresh);
      };
      const confirm = () => {
        actions.replaceChildren();
        const q = document.createElement('p');
        q.className = 'scr-question';
        q.textContent = '저장된 진행을 지우고 새로 시작할까요?';
        const yes = button('예', true);
        yes.onclick = () => done('new');
        const no = button('아니요');
        no.onclick = main;
        actions.append(q, yes, no);
      };
      main();
    });
  },

  chapterEnd(clues: ClueDef[]): Promise<'roam' | 'restart'> {
    return new Promise((resolve) => {
      const el = open(
        'chapter-end',
        `<div class="scr-panel"><h1>1장 끝 — 마지막 배송</h1><ul class="scr-clues"></ul>` +
          `<p class="scr-teaser">다음 이야기 — 이그니스 채굴장에서 같은 신호가 잡힌다.</p><div class="scr-actions"></div></div>`,
      );
      const list = el.querySelector('.scr-clues')!;
      for (const c of clues) {
        const li = document.createElement('li');
        li.innerHTML = '<b></b><span></span>';
        li.querySelector('b')!.textContent = c.name;
        li.querySelector('span')!.textContent = c.description;
        list.append(li);
      }
      const actions = el.querySelector('.scr-actions')!;
      const roam = button('계속 둘러보기', true);
      roam.onclick = () => (close(), resolve('roam'));
      const restart = button('처음부터');
      restart.onclick = () => (close(), resolve('restart'));
      actions.append(roam, restart);
    });
  },
};
