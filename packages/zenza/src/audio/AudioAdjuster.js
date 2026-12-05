// GENERATED FROM tools/typescript-stage1/nico-src/AudioAdjuster.ts (Task901). Edit the .ts and run npm run nico:sync.
//===BEGIN===
/*
 * Task 074: 音量まわりの自動調整をまとめる仕組み。
 *
 * 本家ニコニコの「音声の自動調整」は、動画ごとに測った音の大きさ
 * （視聴JSON media.domand.audios[].loudnessCollection の type:"video" の値）を
 * 音量に掛けて、動画ごとの音量差を小さくする機能。
 *
 * ここでは「音量に掛ける倍率を決めるモジュール」を後から足せる形にしてある。
 * 各モジュールは次の形で、掛け算で合成される（1 = 変化なし）。
 *
 *   AudioAdjuster.register({
 *     id: 'loudnessNormalize',      // 一意な名前
 *     label: '音量の自動調整',       // 表示用
 *     configKey: 'audio.autoAdjust',// この設定がONの時だけ効く（省略可）
 *     getGain(context) { return 0.9; } // 1 = 変化なし。context は setContext() で渡した情報
 *   });
 *
 * context は動画が変わるたびに setContext() で丸ごと差し替える。
 * 現在は {loudness, watchId, isYouTube} を入れている。
 *
 * 【Task1168】1 より大きい倍率は、NicoVideoPlayer の VideoPlayer が WebAudio（GainNode と割れ防止の
 * DynamicsCompressor）で上げる。上げられない時（旧システムの動画・音の許可がまだ等）は 1 で止める。
 */
const AudioAdjuster = (() => {
    const modules = new Map();
    const listeners = new Set();
    let config = null;
    let context = {};
    let gain = 1;
    const isEnabled = (module) => !module.configKey || !config || !!config.props[module.configKey];
    const calc = () => {
        let result = 1;
        for (const module of modules.values()) {
            if (!isEnabled(module)) {
                continue;
            }
            let g = 1;
            try {
                g = module.getGain(context, config ? config.props : {});
            }
            catch (e) {
                window.console.warn('音量調整モジュールでエラー', module.id, e);
                g = 1;
            }
            if (typeof g === 'number' && isFinite(g) && g > 0) {
                result *= g;
            }
        }
        return result;
    };
    const update = () => {
        const next = calc();
        if (Math.abs(next - gain) < 0.0001) {
            return gain;
        }
        gain = next;
        listeners.forEach(fn => {
            try {
                fn(gain, context);
            }
            catch (e) {
                window.console.warn('音量調整の通知でエラー', e);
            }
        });
        return gain;
    };
    return {
        /** Config を渡すと、各モジュールの configKey の変化を見て自動で再計算する */
        initialize(playerConfig) {
            config = playerConfig;
            modules.forEach(module => {
                for (const key of [module.configKey, ...(module.watchKeys || [])]) {
                    if (key && config.onkey) {
                        config.onkey(key, () => update());
                    }
                }
            });
            update();
        },
        register(module) {
            if (!module || !module.id || typeof module.getGain !== 'function') {
                return;
            }
            modules.set(module.id, module);
            for (const key of [module.configKey, ...(module.watchKeys || [])]) {
                if (config && key && config.onkey) {
                    config.onkey(key, () => update());
                }
            }
            update();
        },
        /** 動画が変わった時に呼ぶ。渡した情報がそのまま各モジュールへ渡る */
        setContext(next = {}) {
            context = next || {};
            return update();
        },
        get context() { return context; },
        /** Task1168: メニューの「この動画」の表示用。モジュールごとの倍率 */
        describe() {
            const props = config ? config.props : {};
            const parts = {};
            for (const module of modules.values()) {
                if (!isEnabled(module)) {
                    continue;
                }
                try {
                    parts[module.id] = module.getGain(context, props);
                }
                catch (_) {
                    parts[module.id] = 1;
                }
            }
            return { context, gain, parts };
        },
        get gain() { return gain; },
        get modules() { return [...modules.values()]; },
        onChange(fn) {
            typeof fn === 'function' && listeners.add(fn);
            return () => listeners.delete(fn);
        },
        /** テスト用。登録済みモジュールと状態を初期化する */
        _reset() {
            modules.clear();
            listeners.clear();
            config = null;
            context = {};
            gain = 1;
        }
    };
})();
/*
 * Task1168: 「音量を自動でそろえる」。
 * 動画ごとに測った音の大きさ（integratedLoudness、LUFS）と目標（audio.targetLoudness、初期 -15 ＝本家と同じ）の差だけ上げ下げする。
 *   倍率 = 10^((目標 - 測った大きさ) / 20)
 * そろえ方（audio.autoAdjustMode）：down＝下げるだけ（本家と同じ）／up＝上げるだけ／both＝上げ下げする（初期）。
 * 上げる量に利用者向けの上限は無い（Task1169、利用者の判断）。測った値が壊れている時の安全装置として +40dB（約100倍）で止める。目標は -24〜-5 LUFS。測った大きさが無い時（旧システムなど）は本家の倍率（下げるだけ）を使う。
 */
const loudnessGain = (context, props) => {
    const p = props || {};
    const mode = ['down', 'up', 'both'].includes(p['audio.autoAdjustMode']) ? p['audio.autoAdjustMode'] : 'both';
    const lufs = context && context.integratedLoudness;
    if (typeof lufs === 'number' && isFinite(lufs)) {
        const target = Math.min(-5, Math.max(-24, Number(p['audio.targetLoudness'] ?? -15) || -15));
        const maxDb = 40; // 見えない安全装置（-55 LUFS のほぼ無音の動画でも目標 -15 まで届く量）
        let db = target - lufs;
        if (mode === 'down') {
            db = Math.min(0, db);
        }
        if (mode === 'up') {
            db = Math.max(0, db);
        }
        db = Math.min(db, maxDb);
        return Math.pow(10, db / 20);
    }
    const loudness = context && context.loudness;
    if (mode === 'up' || typeof loudness !== 'number' || !isFinite(loudness) || loudness <= 0) {
        return 1;
    }
    return Math.min(loudness, 1);
};
AudioAdjuster.register({
    id: 'loudnessNormalize',
    label: '音量を自動でそろえる',
    configKey: 'audio.autoAdjust',
    watchKeys: ['audio.autoAdjustMode', 'audio.targetLoudness'],
    getGain: loudnessGain
});
/* Task1168: 「手で上げる」（audio.manualBoost、1〜3倍）。すべての動画に効く */
AudioAdjuster.register({
    id: 'manualBoost',
    label: '音量を手で上げる',
    watchKeys: ['audio.manualBoost'],
    getGain(_context, props) {
        const v = Number(props && props['audio.manualBoost']);
        return isFinite(v) ? Math.min(3, Math.max(1, v)) : 1;
    }
});
//===END===
export {
  AudioAdjuster
};
