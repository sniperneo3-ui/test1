import type { PoolClient } from 'pg';

export interface LedgerChange {
  playerId: string;
  idempotencyKey: string;
  entryType: 'duel_start' | 'reward';
  energyDelta: number;
  coinDelta: number;
}

export async function applyLedgerChange(client: PoolClient, change: LedgerChange): Promise<boolean> {
  const inserted = await client.query(
    `INSERT INTO economy_ledger (player_id, idempotency_key, entry_type, energy_delta, coin_delta)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (player_id, idempotency_key) DO NOTHING
     RETURNING id`,
    [change.playerId, change.idempotencyKey, change.entryType, change.energyDelta, change.coinDelta]
  );
  if (inserted.rowCount === 0) return false;
  const updated = await client.query(
    `UPDATE players SET energy = energy + $2, coins = coins + $3
     WHERE id = $1 AND energy + $2 >= 0 AND coins + $3 >= 0`,
    [change.playerId, change.energyDelta, change.coinDelta]
  );
  if (updated.rowCount !== 1) throw new Error('Ledger change would violate player balance constraints');
  return true;
}
