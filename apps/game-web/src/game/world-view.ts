import { Color3 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { terrainTile } from './terrain-art';
import { landmarkLabel } from './landmark-label';
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import {
  keeperOutpostPillars,
  chunkCoordFor,
  chunksInRadius,
  chunkKey,
  clipRoad,
} from '@mmo/game-data';
import type { GameData } from '@mmo/game-data';
import type { WorldChunk } from '@mmo/schemas';
import { ferryScenery } from './ferry-scenery';
import { batchStaticProps } from './static-batches';
import { forestScenery } from './forest-scenery';
import { coastalScenery } from './coastal-scenery';
import { Landscape } from './landscape';
import { starterRoads } from './starter-roads';

/**
 * Static world rendering from the validated registry. Atlas regions stream a bounded nearby
 * chunk window and dispose distant geometry/resources. The small original Greenvale enclave
 * retains its existing all-chunk presentation.
 */
export class WorldView {
  private readonly loaded = new Map<string, () => void>();
  private readonly materials = new Map<string, StandardMaterial>();

  constructor(
    private readonly scene: Scene,
    private readonly gameData: GameData,
  ) {}

  private zoneId: string | null = null;
  private centerKey = '';
  private extras: Mesh[] = [];

  dispose(): void {
    for (const dispose of this.loaded.values()) dispose();
    this.loaded.clear();
    const shared = new Set(this.materials.values());
    for (const mesh of this.extras) {
      if (mesh.material && !shared.has(mesh.material as StandardMaterial))
        mesh.material.dispose(true, true);
      mesh.dispose();
    }
    this.extras = [];
    for (const material of this.materials.values()) material.dispose(true, true);
    this.materials.clear();
    this.centerKey = '';
  }

  update(position: { x: number; z: number }): void {
    if (!this.zoneId || this.zoneId === 'zone.greenvale.meadows') return;
    const zone = this.gameData.zone(this.zoneId),
      coord = chunkCoordFor(zone, position),
      key = chunkKey(coord);
    if (key === this.centerKey) return;
    this.centerKey = key;
    const wanted = new Set(chunksInRadius(zone, coord, 2).map((c) => `${zone.id}|${chunkKey(c)}`));
    for (const [key, dispose] of this.loaded)
      if (!wanted.has(key)) {
        dispose();
        this.loaded.delete(key);
      }
    for (const c of chunksInRadius(zone, coord, 2))
      this.loadChunk(this.gameData.worldChunk(zone.id, c), zone.chunkSize);
  }

  get loadedChunkCount(): number {
    return this.loaded.size;
  }

  loadZone(zoneId: string): void {
    this.dispose();
    this.zoneId = zoneId;
    let before = new Set(this.scene.meshes);
    const zone = this.gameData.zone(zoneId);
    this.scene.clearColor.set(...hexToRgb(zone.environment.ambientColor), 1);
    if (zoneId === 'zone.greenvale.meadows') {
      for (const chunk of this.gameData.chunksForZone(zoneId))
        this.loadChunk(chunk, zone.chunkSize);
      before = new Set(this.scene.meshes);
      this.paths();
      for (const node of this.gameData.raw.worldCatalog?.locations.filter(
        (l) => l.zoneId === zoneId && l.kind === 'gate',
      ) ?? [])
        this.sign(
          node.position.x,
          node.position.z,
          node.name,
          'E or World / Travel to follow the road',
        );
    }
    this.scene.fogMode = 3;
    this.scene.fogColor = Color3.FromHexString('#b4ccbf');
    this.scene.fogStart = 40;
    this.scene.fogEnd = 111;
    // Safe zones get a faint ground ring so players can read where enemies will not follow.
    for (const sz of zone.safeZones) {
      const ring = MeshBuilder.CreateTorus(
        `safe_${sz.id}`,
        { diameter: sz.radius * 2, thickness: 0.12, tessellation: 64 },
        this.scene,
      );
      ring.position.set(sz.center.x, 0.05, sz.center.z);
      ring.material = this.material('#c9b46a');
      ring.isPickable = false;
    }
    this.extras = this.scene.meshes.filter((m) => !before.has(m)) as Mesh[];
  }

  /** Visible roads follow the clear corridors already reserved by authoritative world data. */
  private paths(): void {
    let layer = 0;
    const road = (ax: number, az: number, bx: number, bz: number, width: number) => {
      const path = MeshBuilder.CreateGround(
        'greenvale_path',
        { width, height: Math.hypot(bx - ax, bz - az) },
        this.scene,
      );
      path.position.set(
        (ax + bx) / 2,
        (width >= 5 ? 0.028 : 0.014) + layer++ * 0.00047,
        (az + bz) / 2,
      );
      path.rotation.y = Math.atan2(bx - ax, bz - az);
      this.pathSurface(path, width, Math.hypot(bx - ax, bz - az), '#a99972');
      path.isPickable = false;
      path.freezeWorldMatrix();
    };
    for (const segment of starterRoads) road(...segment);
    const square = MeshBuilder.CreateDisc(
      'village_square',
      { radius: 10, tessellation: 32 },
      this.scene,
    );
    square.rotation.x = Math.PI / 2;
    square.position.y = 0.04;
    square.material = this.material('#364047');
    square.isPickable = false;
    this.sign(
      24,
      110,
      'KEEPERS OF THE LAST DOOR',
      '“We closed the door so the spring could dream.”',
    );
    const court = MeshBuilder.CreateGround(
      'keeper_courtyard',
      { width: 15, height: 13 },
      this.scene,
    );
    court.position.set(31, 0.035, 117);
    court.material = this.material('#b9c8bd', 'masonry');
    court.isPickable = false;
    // Shared footprints keep rendered ruins and authoritative collision in agreement.
    for (const [x, z, h] of keeperOutpostPillars) {
      const pillar = MeshBuilder.CreateCylinder(
        'keeper_broken_pillar',
        { diameter: 1, height: h, tessellation: 6 },
        this.scene,
      );
      pillar.position.set(x!, h! / 2, z!);
      pillar.material = this.material('#798476');
      pillar.isPickable = false;
    }
    const oath = MeshBuilder.CreateBox(
      'keeper_oath_stone',
      { width: 1.6, height: 0.8, depth: 0.6 },
      this.scene,
    );
    oath.position.set(24, 0.4, 110);
    oath.material = this.material('#c4b78b');
    oath.isPickable = false;
    const outpostSeal = MeshBuilder.CreateTorus(
      'keeper_closed_seal',
      { diameter: 3, thickness: 0.16, tessellation: 24 },
      this.scene,
    );
    outpostSeal.position.set(33, 0.07, 118);
    outpostSeal.material = this.material('#dbc783');
    outpostSeal.isPickable = false;
    this.sign(8, 12, 'OLD WELL', '“Two watchers. One door. Keep it sleeping.”');
    this.sign(8, 110, 'SPRING CULVERT', 'The same seal faces inward · do not break it');
    for (const [x, z] of [
      [8, 12],
      [8, 110],
    ]) {
      const ring = MeshBuilder.CreateTorus(
        'spring_watcher',
        { diameter: 2.5, thickness: 0.35, tessellation: 20 },
        this.scene,
      );
      ring.position.set(x!, 0.18, z!);
      ring.material = this.material('#bac4b4');
      ring.isPickable = false;
      ring.freezeWorldMatrix();
      const water = MeshBuilder.CreateDisc(
        'spring_water',
        { radius: 1.1, tessellation: 20 },
        this.scene,
      );
      water.rotation.x = Math.PI / 2;
      water.position.set(x!, 0.04, z!);
      water.material = this.material('#ffffff', 'water');
      water.isPickable = false;
      water.freezeWorldMatrix();
    }
    this.sign(43, 5, 'STILLWATER STEPS', 'North around the ridge · Tess’s camp');
    this.sign(61, 41, 'TESS’S CAMP', 'Old records · a sleeping spring');
    this.sign(79, 30, 'SILTBOUND SEAL', 'Leave the blue ground mark before the surge');
    // Shallow decorative water and ruined steps do not add invisible collision.
    const pool = MeshBuilder.CreateDisc(
      'stillwater_pool',
      { radius: 6, tessellation: 32 },
      this.scene,
    );
    pool.rotation.x = Math.PI / 2;
    pool.position.set(87, 0.035, 25);
    pool.material = this.material('#ffffff', 'water');
    pool.isPickable = false;
    pool.freezeWorldMatrix();
    for (let i = 0; i < 8; i++) {
      const step = MeshBuilder.CreateBox(
        'stillwater_step',
        { width: 3, height: 0.12, depth: 0.8 },
        this.scene,
      );
      step.position.set(63 + i * 1.3, 0.06, 38 - i * 1.2);
      step.rotation.y = -0.8;
      step.material = this.material(i % 2 ? '#bac4b4' : '#829b92');
      step.isPickable = false;
      step.freezeWorldMatrix();
    }
    const seal = MeshBuilder.CreateTorus(
      'stillwater_seal',
      { diameter: 6, thickness: 0.2, tessellation: 16 },
      this.scene,
    );
    seal.position.set(75, 0.06, 27);
    seal.material = this.material('#9f987d');
    seal.isPickable = false;
    seal.freezeWorldMatrix();
    this.sign(4, 25, 'NORTHWOOD', 'Wolf dens · follow the road');
    this.sign(27, 4, 'EASTERN ROCKS', 'Beyond the stone ridge');
    this.sign(-12, -15, 'THE HOLLOW', 'South-west hunting trail');
    this.sign(8, -16, 'THE OLD ARMOURY', 'Take a sword · open Bag to equip');
    this.sign(-6, 8, 'ELDER MAREN', 'Speak with E · Wolves at the Edge');
    this.sign(-5, -97, 'OLD WAYSTONE', 'A place to begin again');
    this.sign(-23, -91, 'THE PALE TRAIL', 'Claw marks lead west');
    this.sign(-43, -94, 'BROKEN ROOTS', 'A low growl from the Hollow');
    this.sign(-74, -95, 'THE ROOT-WOUND', 'Violet roots lead to the broken ward');
    this.sign(-96, -86, 'BROKEN WARD', 'Stone shelters from its light');
    // The real boulder north of the ward provides server-authoritative line-of-sight cover.
    for (let i = 0; i < 13; i++) {
      const root = MeshBuilder.CreateBox(
        'wound_root',
        { width: 0.18, height: 0.12, depth: 2.5 },
        this.scene,
      );
      const t = i / 12;
      root.position.set(-62 - t * 31, 0.1, -94 + Math.max(0, t - 0.4) * 17);
      root.rotation.y = -0.7;
      root.material = this.material(i % 2 ? '#a085bd' : '#554161');
      root.isPickable = false;
      root.freezeWorldMatrix();
    }
    const ward = MeshBuilder.CreateTorus(
      'broken_ward',
      { diameter: 5, thickness: 0.25, tessellation: 12 },
      this.scene,
    );
    ward.position.set(-93, 0.08, -82);
    ward.material = this.material('#846a9c');
    ward.isPickable = false;
    ward.freezeWorldMatrix();
    // Non-blocking story dressing: preserve all authoritative terrain/colliders.
    for (const [x, z] of [
      [-15, -92],
      [-25, -90],
      [-34, -91],
      [-45, -93],
      [-51, -94],
    ]) {
      const stone = MeshBuilder.CreateIcoSphere(
        'trail_stone',
        { radius: 0.4, subdivisions: 1 },
        this.scene,
      );
      stone.position.set(x!, 0.12, z!);
      stone.scaling.y = 0.45;
      stone.material = this.material('#d0c3a2');
      stone.isPickable = false;
      stone.freezeWorldMatrix();
    }
    for (let i = 0; i < 5; i++) {
      const root = MeshBuilder.CreateBox(
        'scarred_root',
        { width: 0.25, height: 0.16, depth: 4 },
        this.scene,
      );
      root.position.set(-61 + i * 1.6, 0.08, -96);
      root.rotation.y = i * 0.7;
      root.material = this.material(i % 2 ? '#846a9c' : '#4e4539');
      root.isPickable = false;
      root.freezeWorldMatrix();
    }
  }

  private sign(x: number, z: number, title: string, subtitle: string): void {
    landmarkLabel(this.scene, x, z, title, subtitle);
  }

  private pathSurface(mesh: Mesh, width: number, length: number, ink: string) {
    const uv = mesh.getVerticesData('uv')!;
    for (let i = 1; i < uv.length; i += 2) uv[i] = (uv[i]! * length) / width;
    mesh.setVerticesData('uv', uv);
    mesh.material = this.material(ink, width <= 4 ? 'lane' : 'paving');
  }

  /** Tint at shared world coordinates to break up repetition across chunk boundaries. */
  private groundSurface(mesh: Mesh, zone: string, hex: string) {
    const vault = zone.includes('vault');
    const green = zone === 'zone.greenvale.meadows' || hex === '#64865b';
    const finish = vault ? 'masonry' : green ? 'meadow' : 'rock';
    mesh.material = this.material(green ? '#ffffff' : hex, finish);
    const vertices = mesh.getVerticesData('position')!;
    const tint: number[] = [];
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i]! + mesh.position.x,
        z = vertices[i + 2]! + mesh.position.z;
      const light =
        0.92 +
        0.09 * Math.sin(x * 0.39 + z * 0.23) +
        0.076 * Math.sin(x * 0.13 - z * 0.36) +
        0.05 * Math.cos(z * 1.12 - x * 0.49);
      const warm = Math.sin(0.12 * x) * Math.cos(0.2 * z);
      tint.push(light + warm * 0.14, light, 0.96 * light - warm * 0.13, 1);
    }
    mesh.setVerticesData('color', tint);
    mesh.freezeWorldMatrix();
  }

  /** One painted material per surface and biome, released with the zone. */
  private material(
    hex: string,
    finish?: Parameters<typeof terrainTile>[1] | 'light',
  ): StandardMaterial {
    const key = hex + (finish ?? '');
    let m = this.materials.get(key);
    if (m) return m;
    m = new StandardMaterial('mat_' + key, this.scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = Color3.Black();
    if (finish === 'brush' || finish === 'light') m.backFaceCulling = false;
    if (finish && finish !== 'light') {
      const tex = terrainTile(this.scene, finish);
      if (finish === 'meadow' || finish === 'rock' || finish === 'masonry')
        tex.uScale = tex.vScale = finish === 'masonry' ? 8 : 4;
      if (finish === 'paving' || finish === 'lane') m.diffuseColor = Color3.White();
      if (finish === 'water') {
        m.specularColor.set(0.5, 0.76, 0.8);
        m.specularPower = 12;
      }
      m.diffuseTexture = tex;
    }
    this.materials.set(key, m);
    return m;
  }

  private loadChunk(chunk: WorldChunk, size: number): void {
    const key = `${chunk.zoneId}|${chunk.coord.cx},${chunk.coord.cz}`;
    if (this.loaded.has(key)) return;
    const disposables: { dispose(): void }[] = [];
    const ground = MeshBuilder.CreateGround(
      `ground_${key}`,
      { width: size, height: size, subdivisions: 24 },
      this.scene,
    );
    ground.position.set(chunk.coord.cx * size + size / 2, 0, chunk.coord.cz * size + size / 2);
    this.groundSurface(ground, chunk.zoneId, chunk.groundColor);
    ground.isPickable = false;
    disposables.push(ground);

    const artist = new Landscape(chunk);
    const atlas = this.gameData.raw.worldCatalog;
    if (atlas?.regions.some((r) => r.zoneId === chunk.zoneId)) {
      const paint = (hex: string) => this.material(hex);
      const shrines = atlas.locations.filter(
        (l) => l.zoneId === chunk.zoneId && l.id.endsWith('.cave'),
      );
      disposables.push(
        ...coastalScenery(this.scene, chunk, size, paint, shrines),
        ...forestScenery(this.scene, chunk, size, paint, shrines),
      );
      const bounds = {
        minX: chunk.coord.cx * size,
        minZ: chunk.coord.cz * size,
        maxX: (chunk.coord.cx + 1) * size,
        maxZ: (chunk.coord.cz + 1) * size,
      };
      for (const road of atlas.roads.filter((r) => r.zoneId === chunk.zoneId))
        for (let i = 1; i < road.points.length; i++) {
          const line = clipRoad(road.points[i - 1]!, road.points[i]!, bounds);
          if (!line) continue;
          artist.road(line.a.x, line.a.z, line.b.x, line.b.z, road.width);
          const path = MeshBuilder.CreateGround(
            `road_${key}_${road.id}`,
            { width: road.width, height: Math.hypot(line.b.x - line.a.x, line.b.z - line.a.z) },
            this.scene,
          );
          path.position.set((line.a.x + line.b.x) / 2, 0.025, (line.a.z + line.b.z) / 2);
          path.rotation.y = Math.atan2(line.b.x - line.a.x, line.b.z - line.a.z);
          this.pathSurface(
            path,
            road.width,
            Math.hypot(line.b.x - line.a.x, line.b.z - line.a.z),
            '#ac9c79',
          );
          path.isPickable = false;
          path.freezeWorldMatrix();
          disposables.push(path);
        }
      for (const l of atlas.locations.filter(
        (l) =>
          l.zoneId === chunk.zoneId &&
          Math.floor(l.position.x / size) === chunk.coord.cx &&
          Math.floor(l.position.z / size) === chunk.coord.cz,
      )) {
        const label = landmarkLabel(this.scene, l.position.x, l.position.z, l.name);
        label.name = 'label_' + l.id;
        const material = label.material!;
        disposables.push(label, { dispose: () => material.dispose(true, true) });
        if (l.kind === 'quest_hub' || l.kind === 'settlement') {
          // Route each of the four doorstep walks into the nearest part of the market lane.
          const x = l.position.x,
            z = l.position.z;
          artist.market(x, z);
          const lane = (u: number, v: number, length: number, across = false) => {
            const path = MeshBuilder.CreateGround(
              'market_' + l.id,
              { width: 2.8, height: length },
              this.scene,
            );
            path.position.set(u, across ? 0.018 : 0.013, v);
            path.rotation.y = across ? Math.PI / 2 : 0;
            this.pathSurface(path, 2.8, length, '#ac9c79');
            path.isPickable = false;
            path.freezeWorldMatrix();
            disposables.push(path);
          };
          lane(x, z, 50.8, true);
          for (const side of [-1, 1]) lane(x + 24 * side, z, 40.7);
        }
        if (l.kind === 'port') {
          const basin = MeshBuilder.CreateGround(
            `water_${l.id}`,
            { width: 32, height: 20 },
            this.scene,
          );
          basin.position.set(l.position.x, 0.02, l.position.z - 14);
          basin.material = this.material('#ffffff', 'water');
          basin.isPickable = false;
          disposables.push(basin);
          const landing = ferryScenery(this.scene, l.id, l.position, l.zoneId, paint);
          disposables.push(...batchStaticProps(landing, l.id));
        }
      }
      const zone = this.gameData.zone(chunk.zoneId),
        b = zone.bounds;
      for (const [edge, x, z, w, d] of [
        ['west', bounds.minX, bounds.minZ + size / 2, 2, size],
        ['east', bounds.maxX, bounds.minZ + size / 2, 2, size],
        ['south', bounds.minX + size / 2, bounds.minZ, size, 2],
        ['north', bounds.minX + size / 2, bounds.maxZ, size, 2],
      ] as const) {
        if (!(
          (edge === 'west' && chunk.coord.cx === b.minCx) ||
          (edge === 'east' && chunk.coord.cx === b.maxCx) ||
          (edge === 'south' && chunk.coord.cz === b.minCz) ||
          (edge === 'north' && chunk.coord.cz === b.maxCz)
        ))
          continue;
        const cliff = MeshBuilder.CreateBox(
          `cliff_${key}_${edge}`,
          { width: w, height: 8, depth: d },
          this.scene,
        );
        cliff.position.set(x, 3, z);
        cliff.material = this.material('#77766f');
        cliff.isPickable = false;
        disposables.push(cliff);
      }
    }

    const scenery = artist.build(this.scene, this.material('#ffffff', 'brush'), size);
    const light = artist.lights.build(this.scene, this.material('#ffffff', 'light'));
    if (scenery) disposables.push(scenery);
    if (light) disposables.push(light);
    // Explicit (non-prop) colliders are drawn as plain walls/posts so nothing blocks invisibly.
    for (const [i, c] of chunk.colliders.entries()) {
      const id = `collider_${key}_${i}`;
      const mesh =
        c.shape === 'box'
          ? MeshBuilder.CreateBox(
              id,
              { width: c.halfWidth * 2, depth: c.halfDepth * 2, height: c.blocksSight ? 3 : 1 },
              this.scene,
            )
          : MeshBuilder.CreateCylinder(
              id,
              { diameter: c.radius * 2, height: c.blocksSight ? 3 : 1 },
              this.scene,
            );
      mesh.position.set(c.x, c.blocksSight ? 1.5 : 0.5, c.z);
      if (c.shape === 'box') mesh.rotation.y = c.rotationY;
      mesh.material = this.material('#6b6258');
      mesh.isPickable = false;
      mesh.freezeWorldMatrix();
      disposables.push(mesh);
    }
    this.loaded.set(key, () => disposables.forEach((d) => d.dispose()));
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const c = Color3.FromHexString(hex);
  return [c.r, c.g, c.b];
}
