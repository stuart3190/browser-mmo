import {
  compileContentCatalog,
  legacyContentManifest,
  RawGameDataSchema,
  contentPacks,
  GameData,
} from './index';
import roster from './starter-classes.fixture.json';
/** Original two-playable-class input at 2c47b27. Keep historical checkpoint hashes independent
 * of balance changes to the live roster. Intentionally imported only in tests. */
export const starterManifest = {
  ...legacyContentManifest,
  classes: RawGameDataSchema.shape.classes.parse(roster.classes),
  abilities: RawGameDataSchema.shape.abilities.parse(roster.abilities),
};
/** Historical Greenvale fixtures; never used by production runtime. */
export function getStarterGameData(): GameData {
  return GameData.load(
    compileContentCatalog(
      starterManifest,
      contentPacks.filter((p) => p.schemaVersion === 1),
    ),
  );
}
