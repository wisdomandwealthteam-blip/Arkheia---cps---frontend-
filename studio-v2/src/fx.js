import * as THREE from 'three';

/**
 * fx.js — Subtle, zero-timer placement dust puffs.
 * A tiny sprite pool animated purely by the frame loop's dt.
 */

function makeDustTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createDustFx({ scene, maxParticles = 42 }) {
  const group = new THREE.Group();
  group.name = 'PlaceDust';
  scene.add(group);

  const texture = makeDustTexture();
  const pool = [];
  for (let i = 0; i < maxParticles; i += 1) {
    const material = new THREE.SpriteMaterial({
      map: texture, color: 0xefe4cf, transparent: true, opacity: 0, depthWrite: false, fog: true,
    });
    const sprite = new THREE.Sprite(material);
    sprite.visible = false;
    sprite.renderOrder = 8;
    group.add(sprite);
    pool.push({ sprite, active: false, life: 0, maxLife: 0.7, vx: 0, vy: 0, vz: 0, size: 0.3, alpha: 0.45 });
  }

  const spawn = (position, { color = 0xe6d8be, count = 9, motion = 1 } = {}) => {
    if (motion <= 0) return;
    const n = Math.max(3, Math.round(count * (motion < 1 ? 0.65 : 1)));
    let spawned = 0;
    for (let pass = 0; pass < pool.length && spawned < n; pass += 1) {
      const p = pool[pass];
      if (p.active) continue;
      const angle = (spawned / n) * Math.PI * 2 + (spawned * 1.37) % 1.2;
      const radius = 0.18 + ((spawned * 37) % 10) * 0.05;
      const speed = (0.45 + ((spawned * 13) % 7) * 0.075) * (motion < 1 ? 0.65 : 1);
      p.active = true;
      p.life = 0;
      p.maxLife = 0.52 + ((spawned * 11) % 6) * 0.045;
      p.vx = Math.cos(angle) * speed;
      p.vz = Math.sin(angle) * speed;
      p.vy = 0.34 + ((spawned * 7) % 5) * 0.07;
      p.size = 0.24 + ((spawned * 17) % 7) * 0.045;
      p.alpha = (motion < 1 ? 0.3 : 0.42);
      p.sprite.position.set(position.x + Math.cos(angle) * radius, position.y + 0.12, position.z + Math.sin(angle) * radius);
      p.sprite.material.color.setHex(color);
      p.sprite.material.opacity = 0;
      p.sprite.material.rotation = angle;
      p.sprite.scale.setScalar(p.size);
      p.sprite.visible = true;
      spawned += 1;
    }
  };

  const update = (rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    for (const p of pool) {
      if (!p.active) continue;
      p.life += dt;
      const k = Math.min(1, p.life / p.maxLife);
      const drag = 1 - Math.min(0.9, dt * 2.4);
      p.vx *= drag;
      p.vz *= drag;
      p.vy *= 1 - Math.min(0.9, dt * 1.1);
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const scale = p.size * (0.72 + k * 1.35);
      p.sprite.scale.setScalar(scale);
      p.sprite.material.opacity = p.alpha * (1 - k) ** 1.5;
      if (k >= 1) {
        p.active = false;
        p.sprite.visible = false;
      }
    }
  };

  return { spawn, update };
}

export default createDustFx;
