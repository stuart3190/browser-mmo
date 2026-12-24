import { useState } from 'react';
import { ContainerGrid } from './ContainerGrid';
import { Wallet } from './InventoryWindow';
import { Tabs, Window } from './Window';

/**
 * Bank: personal character vault and the account-wide shared vault, with the backpack below so
 * items can be deposited without opening another window. Placeholder rule: the bank can be opened
 * anywhere (no banker NPC proximity check yet).
 */
export function BankWindow() {
  const [tab, setTab] = useState<'character_vault' | 'account_vault'>('character_vault');
  return (
    <Window id="bank" title="Bank">
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { id: 'character_vault', label: 'Personal vault' },
          { id: 'account_vault', label: 'Shared vault' },
        ]}
      />
      <div className="vault-seal" aria-hidden="true">
        <svg
          viewBox="0 0 52 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        >
          <path d="M6 20V13Q6 5 14 5H38Q46 5 46 13V20ZM6 20V36H46V20M15 5V36M37 5V36M10 19V14Q10 10 14 10M38 10Q42 10 42 14V19M10 24V32H15M37 32H42V24" />
          <path d="M20 16H32V25L26 29L20 25Z" fill="#3d3222" />
          <path d="M26 18L28 21L26 25L24 21Z" fill="currentColor" />
        </svg>
      </div>
      <ContainerGrid kind={tab} />
      <h3 className="subhead">Backpack</h3>
      <ContainerGrid kind="backpack" />
      <Wallet />
    </Window>
  );
}
