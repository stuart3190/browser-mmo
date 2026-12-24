import { getGameData } from '@mmo/game-data';
import type { PlayerCharacter } from '@mmo/schemas';
import type { ApiClient } from './api';

/** Provider-aware login and character select/create screen. */
export function showLogin(
  root: HTMLElement,
  api: ApiClient,
): Promise<{ token: string; character: PlayerCharacter }> {
  const classes = [...getGameData().classes.values()].filter((c) => c.playable);
  const panel = document.createElement('div');
  panel.className = 'login';
  panel.innerHTML = `
    <header class="title-lockup">
      <img src="/belfry.svg" width="150" height="82" alt="" />
      <h1 class="game-title"><span>Broken</span> <span>Odyssey</span></h1>
      <div class="saga">The Bell Roads</div>
    </header>
    <div class="gate">
    <p class="login-intro">The drowned bells are ringing again.</p>
    <form id="login-form">
      <label>Username <input name="username" autocomplete="username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9_]+" /></label>
      <label id="password-label" hidden>Password <input name="password" type="password" autocomplete="current-password" maxlength="128" /></label>
      <button type="submit" class="seal-button" disabled>Log in</button>
    </form>
    <div id="chars" hidden>
      <div id="char-list" aria-label="Returning heroes"></div>
      <form id="create-form">
        <div class="creation-title">Create a hero</div>
        <label>Character name<input name="name" placeholder="Name your hero" autocomplete="off" required minlength="3" maxlength="20" /></label>
        <div id="class-cards" role="group" aria-label="Choose a class"></div>
        <select name="classId">${classes.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
        <p class="class-hint" id="class-hint" aria-live="polite"></p>
        <button type="submit" class="seal-button">Begin your adventure</button>
      </form>
    </div>
    <p id="login-error" class="error" role="alert"></p></div>`;
  root.appendChild(panel);
  const select = panel.querySelector<HTMLSelectElement>('select[name=classId]')!;
  const classHint = panel.querySelector<HTMLElement>('#class-hint')!;
  const classCards = panel.querySelector<HTMLElement>('#class-cards')!;
  const cards = classes.map((c) => {
    const card = document.createElement('label');
    const choice = document.createElement('input');
    choice.type = 'radio';
    choice.name = 'heroClass';
    choice.value = c.id;
    choice.setAttribute('aria-describedby', 'class-hint');
    card.className = 'class-card';
    card.dataset.class = c.id;
    const portrait = document.createElement('span');
    portrait.className = 'hero-art';
    portrait.dataset.hero = c.id;
    portrait.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.textContent = c.name;
    card.append(choice, portrait, title);
    choice.addEventListener('change', () => {
      select.value = c.id;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    classCards.appendChild(card);
    return choice;
  });
  const updateHint = () => {
    for (const choice of cards) choice.checked = choice.value === select.value;
    classHint.textContent = classes.find((c) => c.id === select.value)?.description ?? '';
  };
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.setAttribute('aria-describedby', 'class-hint');
  select.addEventListener('change', updateHint);
  updateHint();
  const err = panel.querySelector<HTMLElement>('#login-error')!;
  let provider = '';
  void api
    .providers()
    .then(({ providers }) => {
      provider = providers.includes('password')
        ? 'password'
        : providers.includes('dev')
          ? 'dev'
          : '';
      panel.querySelector<HTMLElement>('#password-label')!.hidden = provider !== 'password';
      panel.querySelector<HTMLInputElement>('[name=password]')!.required = provider === 'password';
      panel.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled = !provider;
      if (!provider) err.textContent = 'Login is unavailable';
    })
    .catch(() => {
      err.textContent = 'Cannot reach login service';
    });
  const list = panel.querySelector<HTMLElement>('#char-list')!;

  return new Promise((resolve) => {
    let token = '';
    const choose = (c: PlayerCharacter) => {
      panel.remove();
      resolve({ token, character: c });
    };
    const renderChars = (chars: PlayerCharacter[]) => {
      list.innerHTML = '';
      for (const c of chars) {
        const b = document.createElement('button');
        const name = getGameData().classes.get(c.classId)?.name ?? c.classId;
        b.setAttribute('aria-label', `Play ${c.name} (level ${c.level} ${name})`);
        const portrait = document.createElement('span');
        portrait.className = 'hero-art';
        portrait.dataset.hero = c.classId;
        const title = document.createElement('strong');
        title.textContent = c.name;
        const level = document.createElement('small');
        level.textContent = `Level ${c.level} · ${name}`;
        const play = document.createElement('span');
        play.textContent = 'Play';
        b.append(portrait, title, level, play);
        b.onclick = () => choose(c);
        list.appendChild(b);
      }
    };
    panel.querySelector<HTMLFormElement>('#login-form')!.onsubmit = async (e) => {
      e.preventDefault();
      err.textContent = '';
      try {
        const username = new FormData(e.target as HTMLFormElement).get('username') as string;
        token = (
          await api.login(
            username,
            new FormData(e.target as HTMLFormElement).get('password') as string,
            provider,
          )
        ).token;
        renderChars((await api.listCharacters()).characters);
        panel.querySelector<HTMLElement>('#login-form')!.hidden = true;
        panel.querySelector<HTMLElement>('#chars')!.hidden = false;
      } catch (ex) {
        err.textContent = (ex as Error).message;
      }
    };
    panel.querySelector<HTMLFormElement>('#create-form')!.onsubmit = async (e) => {
      e.preventDefault();
      err.textContent = '';
      try {
        const fd = new FormData(e.target as HTMLFormElement);
        const { character } = await api.createCharacter(
          fd.get('name') as string,
          fd.get('classId') as string,
        );
        choose(character);
      } catch (ex) {
        err.textContent = (ex as Error).message;
      }
    };
  });
}
