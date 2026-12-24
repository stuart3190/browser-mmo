import { type CSSProperties, useEffect, useState } from 'react';
import type { MarketplaceListing } from '@mmo/schemas';
import { isCurrentlyTradeable, listingFee, saleFee } from '@mmo/game-data';
import { useGame } from './context';
import { Tabs } from './Window';
import { ItemGlyph } from './ItemGlyph';

type Scope = 'public' | 'inbox' | 'mine' | 'sell';
function feedback(error: unknown) {
  return error instanceof Error ? error.message : 'Trade unavailable';
}
export function TradingPost() {
  const { state, gameData, actions } = useGame();
  const api = actions.api,
    c = state.character,
    rules = gameData.raw.marketplaceRules;
  const [scope, setScope] = useState<Scope>('public');
  const [page, setPage] = useState(0);
  const [nonce, refresh] = useState(0);
  const [rows, setRows] = useState<MarketplaceListing[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [itemId, setItem] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('100');
  const [hours, setHours] = useState(24);
  const [error, setError] = useState('');
  const stock = [
    ...state.items.inContainer('backpack'),
    ...state.items.inContainer('material_pouch'),
  ].filter(
    (i) =>
      i.template.marketplaceAllowed &&
      !i.instance.flags.locked &&
      isCurrentlyTradeable(i.template, i.instance.binding),
  );
  const item = stock.find((i) => i.instance.id === itemId);
  const price = Number(amount);
  const valid = Number.isSafeInteger(price) && price >= rules.minPrice && price <= 9999999999;
  const key = JSON.stringify([itemId, item?.instance.version, name.trim(), price, hours]);
  function select(s: Scope, p = 0) {
    setScope(s);
    setPage(p);
    setRows(null);
    setConfirm('');
    setError('');
    refresh((n) => n + 1);
  }
  useEffect(() => {
    if (scope === 'sell') return;
    let alive = true;
    void api
      .listings(scope, c.id, page)
      .then((r) => {
        if (alive) setRows(r.listings);
      })
      .catch((e: unknown) => {
        if (alive) {
          setRows([]);
          setError(feedback(e));
        }
      });
    return () => {
      alive = false;
    };
  }, [api, c.id, nonce, scope, page]);
  async function act(id: string, go: () => Promise<unknown>, message: string, next: Scope) {
    if (busy) return;
    if (confirm !== id) {
      setConfirm(id);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await go();
      state.toast(message);
      setItem('');
      setName('');
      select(next);
    } catch (err) {
      setError(feedback(err));
      setConfirm('');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="trading-post">
      <h3 className="market-heading">
        <svg
          viewBox="0 0 60 58"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="30" cy="28" r="22" opacity=".23" />
          <path
            d="M30 5L34 12L30 18L26 12Z M30 18V47M24 40L30 47L36 40M18 51H42M22 48H38"
            fill="#896544"
          />
          <path d="M6 15Q12 22 20 18Q30 12 40 18Q48 22 54 15M12 20L4 35H20L12 20ZM48 20L40 35H56L48 20Z" />
          <path d="M4 35Q11 46 20 35ZM40 35Q48 46 56 35Z" fill="#b48351" />
        </svg>
        Trading Post
      </h3>
      <Tabs
        value={scope}
        onChange={select}
        options={[
          { id: 'public', label: 'Market' },
          { id: 'inbox', label: 'Offers' },
          { id: 'mine', label: 'Listed' },
          { id: 'sell', label: 'Sell' },
        ]}
      />
      {error && (
        <p className="tt-unmet" role="alert">
          {error}
        </p>
      )}
      {scope === 'sell' ? (
        <>
          <label>
            Whole stack
            <select
              aria-label="Stack to sell"
              value={item?.instance.id ?? ''}
              onChange={(e) => setItem(e.target.value)}
            >
              <option value="">Choose an item…</option>
              {stock.map((i) => (
                <option key={i.instance.id} value={i.instance.id}>
                  {i.template.name} ×{i.instance.quantity} ·{' '}
                  {gameData.rarities.get(i.instance.rarityId)?.name}{' '}
                  {i.instance.durability
                    ? ' · ' + i.instance.durability.current + '/' + i.instance.durability.max
                    : ''}
                </option>
              ))}
            </select>
          </label>
          {!stock.length && (
            <p className="small">Carry an unlocked, unbound tradeable item to sell it.</p>
          )}
          <label>
            Private buyer (optional)
            <input
              placeholder="Leave blank for public market"
              maxLength={20}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Price in copper
            <input
              type="number"
              min={rules.minPrice}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Duration
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              {rules.listingDurationsHours.map((h) => (
                <option value={h} key={h}>
                  {h} hours
                </option>
              ))}
            </select>
          </label>
          {valid && (
            <p className="small">
              Pay {listingFee(rules, price)} copper now, non-refundable. Receive{' '}
              {price - saleFee(rules, price)} copper if sold.
            </p>
          )}
          <button
            disabled={busy || !item || !valid}
            onClick={() =>
              item &&
              void act(
                key,
                () =>
                  api.listOffer({
                    characterId: c.id,
                    itemInstanceId: item.instance.id,
                    expectedVersion: item.instance.version,
                    price,
                    durationHours: hours,
                    ...(name.trim() ? { recipientName: name.trim() } : {}),
                  }),
                name.trim() ? 'Private offer sent' : 'Listed on the market',
                'mine',
              )
            }
          >
            {confirm === key ? 'Confirm · ' : ''}
            {name.trim() ? 'Offer to ' + name.trim() : 'List publicly'}
            {item ? ' · ' + item.template.name + ' ×' + item.instance.quantity : ''}
          </button>
        </>
      ) : (
        <>
          <button className="secondary" disabled={busy} onClick={() => select(scope, page)}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M21 11A9 9 0 1 0 18 19M21 4V11H14" />
            </svg>
            Refresh
          </button>
          {!rows ? (
            <p>Checking offers…</p>
          ) : rows.length === 0 ? (
            <p className="muted small market-empty">
              {scope === 'inbox'
                ? 'Private offers addressed to this character appear here.'
                : 'No active listings on this page.'}
            </p>
          ) : (
            rows.slice(0, 10).map((r) => {
              const mine = r.sellerAccountId === c.accountId;
              const template = gameData.itemTemplates.get(r.templateId);
              return (
                <section
                  key={r.id}
                  className="dialogue-quest"
                  style={{ '--quality': gameData.rarities.get(r.rarityId)?.color } as CSSProperties}
                >
                  {template && <ItemGlyph template={template} />}
                  <strong>
                    {template?.name} ×{r.quantity}
                  </strong>
                  <p className="small">
                    {r.sellerName} · {r.recipientName ? 'For ' + r.recipientName : 'Public'}
                    {r.condition
                      ? ' · Condition ' + r.condition.current + '/' + r.condition.max
                      : ''}{' '}
                    <time dateTime={r.expiresAt}>
                      Ends {new Date(r.expiresAt).toLocaleString()}
                    </time>
                  </p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void act(
                        r.id,
                        () => (mine ? api.cancelOffer(r.id) : api.buyOffer(r, c.id)),
                        mine ? 'Item returned' : 'Purchase complete',
                        scope,
                      )
                    }
                  >
                    {confirm === r.id ? 'Confirm · ' : ''}
                    {mine ? 'Cancel listing' : 'Buy'} · {r.price} copper
                  </button>
                </section>
              );
            })
          )}
          {page > 0 && <button onClick={() => select(scope, page - 1)}>Previous</button>}
          {rows && rows.length > 10 && (
            <button onClick={() => select(scope, page + 1)}>Next</button>
          )}
        </>
      )}
    </div>
  );
}
