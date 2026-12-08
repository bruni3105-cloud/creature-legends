// Kleine Zusätze für die Babylon-Standard-Materialien:
//  • SplatPlugin: mischt Gras, Erde und Stein nach der Bodenkarte (mit natürlichen Übergängen)
//  • WindPlugin: lässt Gras, Blumen und Baumkronen sanft im Wind wiegen
// Beide werden erst erzeugt, wenn Babylon geladen ist.

export function makePlugins(B) {
  class SplatPlugin extends B.MaterialPluginBase {
    constructor(material, opts) {
      super(material, 'CLSplat', 200, { CL_SPLAT: false });
      this.opts = opts; // { splat, grass, dirt, stone, cloud, tiles:[g,d,s,cloud] }
      this.cloudOffset = [0, 0];
      this._isEnabled = true; // eigener Schalter (die Basisklasse hat keinen) – ohne ihn bleibt der Shader aus
      this._enable(true);
    }
    getClassName() { return 'CLSplatPlugin'; }
    prepareDefines(defines) { defines.CL_SPLAT = this._isEnabled; }
    isReadyForSubMesh() {
      const o = this.opts;
      return [o.splat, o.grass, o.dirt, o.stone, o.cloud].every((t) => t.isReady());
    }
    getSamplers(samplers) { samplers.push('clSplatSampler', 'clGrassSampler', 'clDirtSampler', 'clStoneSampler', 'clCloudSampler'); }
    getActiveTextures(list) { const o = this.opts; list.push(o.splat, o.grass, o.dirt, o.stone, o.cloud); }
    hasTexture(t) { const o = this.opts; return [o.splat, o.grass, o.dirt, o.stone, o.cloud].includes(t); }
    getUniforms() {
      return {
        ubo: [{ name: 'clTiles', size: 4, type: 'vec4' }, { name: 'clCloud', size: 2, type: 'vec2' }],
        fragment: `#ifdef CL_SPLAT
uniform vec4 clTiles;
uniform vec2 clCloud;
#endif`,
      };
    }
    bindForSubMesh(ubo) {
      if (!this._isEnabled) return;
      const o = this.opts;
      ubo.updateFloat4('clTiles', o.tiles[0], o.tiles[1], o.tiles[2], o.tiles[3]);
      ubo.updateFloat2('clCloud', this.cloudOffset[0], this.cloudOffset[1]);
      ubo.setTexture('clSplatSampler', o.splat);
      ubo.setTexture('clGrassSampler', o.grass);
      ubo.setTexture('clDirtSampler', o.dirt);
      ubo.setTexture('clStoneSampler', o.stone);
      ubo.setTexture('clCloudSampler', o.cloud);
    }
    getCustomCode(shaderType) {
      if (shaderType !== 'fragment') return null;
      return {
        CUSTOM_FRAGMENT_DEFINITIONS: `#ifdef CL_SPLAT
uniform sampler2D clSplatSampler;
uniform sampler2D clGrassSampler;
uniform sampler2D clDirtSampler;
uniform sampler2D clStoneSampler;
uniform sampler2D clCloudSampler;
#endif`,
        CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `#if defined(CL_SPLAT) && defined(DIFFUSE)
{
  vec2 clUV = vDiffuseUV;
  vec3 clW = texture2D(clSplatSampler, clUV).rgb;
  vec3 clG = texture2D(clGrassSampler, clUV * clTiles.x).rgb;
  vec3 clD = texture2D(clDirtSampler, clUV * clTiles.y).rgb;
  vec3 clS = texture2D(clStoneSampler, clUV * clTiles.z).rgb;
  vec3 clH = vec3(dot(clG, vec3(0.333)), dot(clD, vec3(0.333)), dot(clS, vec3(0.333)));
  vec3 clHW = clW + clH * 0.45;
  float clM = max(max(clHW.x, clHW.y), clHW.z) - 0.14;
  vec3 clB = max(clHW - vec3(clM), vec3(0.0));
  clB /= max(clB.x + clB.y + clB.z, 0.0001);
  vec3 clCol = clG * clB.x + clD * clB.y + clS * clB.z;
  float clCl = texture2D(clCloudSampler, clUV * clTiles.w + clCloud).r;
  clCol *= mix(0.8, 1.04, smoothstep(0.32, 0.68, clCl));
  baseColor.rgb = clCol * baseColor.rgb * 1.6;
}
#endif`,
      };
    }
  }

  class WindPlugin extends B.MaterialPluginBase {
    constructor(material, opts) {
      super(material, 'CLWind', 210, { CL_WIND: false });
      this.opts = opts; // { amp, base, range, speed }
      this._isEnabled = true;
      this._enable(true);
    }
    getClassName() { return 'CLWindPlugin'; }
    prepareDefines(defines) { defines.CL_WIND = this._isEnabled; }
    getUniforms() {
      return {
        ubo: [{ name: 'clWind', size: 4, type: 'vec4' }],
        vertex: `#ifdef CL_WIND
uniform vec4 clWind;
#endif`,
      };
    }
    bindForSubMesh(ubo) {
      if (!this._isEnabled) return;
      const o = this.opts;
      ubo.updateFloat4('clWind', (performance.now() / 1000) * (o.speed || 1), o.amp, o.base, o.range);
    }
    getCustomCode(shaderType) {
      if (shaderType !== 'vertex') return null;
      return {
        CUSTOM_VERTEX_UPDATE_WORLDPOS: `#ifdef CL_WIND
{
  float clH = clamp((worldPos.y - clWind.z) / clWind.w, 0.0, 1.0);
  float clPh = clWind.x * 1.7 + worldPos.x * 0.35 + worldPos.z * 0.27;
  float clSway = sin(clPh) * 0.7 + sin(clPh * 2.3 + 1.3) * 0.3;
  worldPos.x += clSway * clWind.y * clH;
  worldPos.z += cos(clPh * 0.8) * clWind.y * 0.45 * clH;
}
#endif`,
      };
    }
  }

  return { SplatPlugin, WindPlugin };
}
