import type {
  MarketplaceListing,
  CreateListingRequest,
  CharacterItems,
  CharacterStats,
  Item,
  MoveItemRequest,
  PlayerCharacter,
  SocialCommand,
  SocialView,
  SessionResponse,
} from '@mmo/schemas';
import { config } from './config';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Thin typed HTTP client for the game. All authority lives on the server. */
export class ApiClient {
  token: string | null = null;

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${config.apiUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : null,
    });
    if (res.status === 204) return undefined as T;
    const json = (await res.json()) as T & { error?: { code: string; message: string } };
    if (!res.ok)
      throw new ApiError(json.error?.code ?? 'INTERNAL', json.error?.message ?? res.statusText);
    return json;
  }

  flags(itemInstanceId: string, flags: Partial<Item['instance']['flags']>) {
    return this.request<{ item: Item }>('POST', '/v1/items/flags', { itemInstanceId, ...flags });
  }
  listings(scope: 'public' | 'inbox' | 'mine', characterId: string, page: number) {
    return this.request<{ listings: MarketplaceListing[] }>(
      'GET',
      '/v1/marketplace/listings?' +
        new URLSearchParams({ scope, characterId, offset: String(page * 10), limit: '11' }),
    );
  }
  listOffer(input: CreateListingRequest) {
    return this.request<{ listing: MarketplaceListing }>('POST', '/v1/marketplace/listings', input);
  }
  cancelOffer(id: string) {
    return this.request('POST', '/v1/marketplace/listings/' + id + '/cancel');
  }
  buyOffer(offer: MarketplaceListing, characterId: string) {
    return this.request('POST', '/v1/marketplace/listings/' + offer.id + '/buy', {
      characterId,
      expectedPrice: offer.price,
    });
  }
  socialView(characterId: string, thread?: string) {
    return this.request<SocialView>(
      'GET',
      `/v1/characters/${characterId}/social${thread ? '?thread=' + encodeURIComponent(thread) : ''}`,
    );
  }
  socialCommand(characterId: string, command: SocialCommand) {
    return this.request<void>('POST', `/v1/characters/${characterId}/social`, command);
  }
  providers() {
    return this.request<{ providers: string[] }>('GET', '/v1/auth/providers');
  }
  async login(username: string, password: string, provider: string): Promise<SessionResponse> {
    const s = await this.request<SessionResponse>(
      'POST',
      `/v1/auth/${provider === 'password' ? 'password-login' : 'dev-login'}`,
      { username, password, client: 'game_web' },
    );
    this.token = s.token;
    return s;
  }
  async devLogin(username: string): Promise<SessionResponse> {
    const s = await this.request<SessionResponse>('POST', '/v1/auth/dev-login', {
      username,
      client: 'game_web',
    });
    this.token = s.token;
    return s;
  }
  listCharacters() {
    return this.request<{ characters: PlayerCharacter[] }>('GET', '/v1/characters');
  }
  createCharacter(name: string, classId: string) {
    return this.request<{ character: PlayerCharacter }>('POST', '/v1/characters', {
      name,
      classId,
    });
  }
  /** Server-authoritative move/equip/unequip. Returns every item whose state changed. */
  moveItem(characterId: string, request: MoveItemRequest) {
    return this.request<{ items: Item[] }>(
      'POST',
      `/v1/characters/${characterId}/items/move`,
      request,
    );
  }
  characterStats(characterId: string) {
    return this.request<{ stats: CharacterStats }>('GET', `/v1/characters/${characterId}/stats`);
  }
  characterItems(characterId: string) {
    return this.request<{ items: CharacterItems }>('GET', `/v1/characters/${characterId}/items`);
  }
}
