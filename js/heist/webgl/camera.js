// Scripted cinematic 3D camera controller with trauma decay, hit-stop, kill-cam slow-mo, and reduced motion support

import { clamp, damp } from './math.js';

export class HeistCamera {
  constructor() {
    this.x = 0;
    this.y = 9;
    this.z = 14;
    this.tx = 0;
    this.ty = 1;
    this.tz = 0;
    this.fov = 52 * (Math.PI / 180);
    this.trauma = 0;
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1.0;
    this.reducedMotion = false;
    this.cutsceneTimer = 0;
    this.cutsceneFrom = null;
    this.cutsceneTo = null;
    this.shakePhase = 0;
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
  }

  snapTo(x, y, z, tx, ty, tz, fovDeg = 52) {
    this.x = x; this.y = y; this.z = z;
    this.tx = tx; this.ty = ty; this.tz = tz;
    this.fov = fovDeg * (Math.PI / 180);
  }

  startSweep(from, to, durationSec = 1.6) {
    if (this.reducedMotion) {
      this.snapTo(to.x, to.y, to.z, to.tx, to.ty, to.tz, to.fovDeg || 52);
      this.cutsceneTimer = 0;
      return;
    }
    this.cutsceneFrom = { ...from };
    this.cutsceneTo = { ...to };
    this.cutsceneDuration = Math.max(0.2, durationSec);
    this.cutsceneTimer = this.cutsceneDuration;
  }

  addTrauma(amount) {
    const scale = this.reducedMotion ? 0.2 : 1.0;
    this.trauma = clamp(this.trauma + amount * scale, 0, 1.0);
  }

  triggerHitStop(durationSec = 0.045) {
    if (this.reducedMotion) return;
    this.hitStopTimer = Math.max(this.hitStopTimer, durationSec);
  }

  triggerKillCam(durationSec = 0.65) {
    if (this.reducedMotion) return;
    this.slowMoTimer = Math.max(this.slowMoTimer, durationSec);
  }

  follow(targetX, targetY, targetZ, offsetX, offsetY, offsetZ, dt, sharpness = 8.5) {
    if (this.cutsceneTimer > 0 && this.cutsceneFrom && this.cutsceneTo) {
      this.cutsceneTimer = Math.max(0, this.cutsceneTimer - dt);
      const u = 1 - this.cutsceneTimer / this.cutsceneDuration;
      const smooth = u * u * (3 - 2 * u);
      this.x = this.cutsceneFrom.x + (this.cutsceneTo.x - this.cutsceneFrom.x) * smooth;
      this.y = this.cutsceneFrom.y + (this.cutsceneTo.y - this.cutsceneFrom.y) * smooth;
      this.z = this.cutsceneFrom.z + (this.cutsceneTo.z - this.cutsceneFrom.z) * smooth;
      this.tx = this.cutsceneFrom.tx + (this.cutsceneTo.tx - this.cutsceneFrom.tx) * smooth;
      this.ty = this.cutsceneFrom.ty + (this.cutsceneTo.ty - this.cutsceneFrom.ty) * smooth;
      this.tz = this.cutsceneFrom.tz + (this.cutsceneTo.tz - this.cutsceneFrom.tz) * smooth;
      return;
    }

    this.x = damp(this.x, targetX + offsetX, sharpness, dt);
    this.y = damp(this.y, targetY + offsetY, sharpness, dt);
    this.z = damp(this.z, targetZ + offsetZ, sharpness, dt);
    this.tx = damp(this.tx, targetX, sharpness * 1.4, dt);
    this.ty = damp(this.ty, targetY, sharpness * 1.4, dt);
    this.tz = damp(this.tz, targetZ, sharpness * 1.4, dt);
  }

  followFirstPerson(eyeX, eyeY, eyeZ, yaw, pitch, dt, fovDeg = 68, sharpness = 28) {
    const targetFov = fovDeg * (Math.PI / 180);
    this.fov = damp(this.fov, targetFov, 10, dt);

    const cp = Math.cos(pitch);
    const fwdX = Math.sin(yaw) * cp;
    const fwdY = Math.sin(pitch);
    const fwdZ = Math.cos(yaw) * cp;
    const lookDist = 6.0;

    if (this.cutsceneTimer > 0 && this.cutsceneFrom && this.cutsceneTo) {
      this.cutsceneTimer = Math.max(0, this.cutsceneTimer - dt);
      const u = 1 - this.cutsceneTimer / this.cutsceneDuration;
      const smooth = u * u * (3 - 2 * u);
      const txGoal = eyeX + fwdX * lookDist;
      const tyGoal = eyeY + fwdY * lookDist;
      const tzGoal = eyeZ + fwdZ * lookDist;
      this.x = this.cutsceneFrom.x + (eyeX - this.cutsceneFrom.x) * smooth;
      this.y = this.cutsceneFrom.y + (eyeY - this.cutsceneFrom.y) * smooth;
      this.z = this.cutsceneFrom.z + (eyeZ - this.cutsceneFrom.z) * smooth;
      this.tx = this.cutsceneFrom.tx + (txGoal - this.cutsceneFrom.tx) * smooth;
      this.ty = this.cutsceneFrom.ty + (tyGoal - this.cutsceneFrom.ty) * smooth;
      this.tz = this.cutsceneFrom.tz + (tzGoal - this.cutsceneFrom.tz) * smooth;
      return;
    }

    this.x = damp(this.x, eyeX, sharpness, dt);
    this.y = damp(this.y, eyeY, sharpness, dt);
    this.z = damp(this.z, eyeZ, sharpness, dt);
    this.tx = this.x + fwdX * lookDist;
    this.ty = this.y + fwdY * lookDist;
    this.tz = this.z + fwdZ * lookDist;
  }

  stepEffects(realDt) {
    this.trauma = Math.max(0, this.trauma - realDt * 2.1);
    this.shakePhase += realDt * 58;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - realDt);
      this.timeScale = 0;
      return 0;
    }
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - realDt);
      this.timeScale = 0.28;
      return realDt * this.timeScale;
    }
    this.timeScale = 1.0;
    return realDt;
  }

  getShakenEye(out) {
    const mag = this.trauma * this.trauma * (this.reducedMotion ? 0.06 : 0.28);
    out[0] = this.x + Math.sin(this.shakePhase * 1.1) * mag;
    out[1] = this.y + Math.cos(this.shakePhase * 1.7) * mag * 0.7;
    out[2] = this.z + Math.sin(this.shakePhase * 0.9) * mag * 0.6;
    return out;
  }
}
