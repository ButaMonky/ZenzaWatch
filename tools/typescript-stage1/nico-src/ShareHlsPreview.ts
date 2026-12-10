/**
 * Canonical TypeScript source for src/ShareHlsPreview.js (Task1177).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules
declare const HlsLibrary: typeof import('./external/HlsLibrary').HlsLibrary;
declare const ShareHlsClipSource: typeof import('./ShareHlsClipSource').ShareHlsClipSource;

const ShareHlsPreview = {
  accepts: (url?: Loose) => ShareHlsClipSource.accepts(url),
  async attach(video?: Loose, url?: Loose, seconds?: Loose, signal?: Loose, targetHeight = 0, onFailure?: Loose) {
    if (!ShareHlsClipSource.accepts(url)) throw Error('この配信で確認再生を利用できません。');
    signal.throwIfAborted();
    const native = !!video.canPlayType('application/vnd.apple.mpegurl');
    const useNative = () => {
      video.crossOrigin = 'use-credentials';
      video.src = url;
    };
    if (native && !(window.MediaSource || (window as Loose).ManagedMediaSource)) { useNative(); return; }
    let Hls: Loose;
    try { Hls = await HlsLibrary.load(); }
    catch (_: Loose) {
      signal.throwIfAborted();
      if (native) { useNative(); return; }
      onFailure({message:'プレビュー用のHLSライブラリを読み込めませんでした。',kind:'module-load',missing:'hlsLibrary'});
      return;
    }
    signal.throwIfAborted();
    if (!Hls?.isSupported()) {
      if (native) { useNative(); return; }
      onFailure({message:'このブラウザーでは配信の確認再生を利用できません。',reason:'not supported',missing:'mediaSource'});
      return;
    }
    const hls = new Hls({autoStartLoad:false, startPosition:seconds, maxBufferLength:3, maxMaxBufferLength:5,
      backBufferLength:0, xhrSetup(xhr?: Loose) { xhr.withCredentials = true; }});
    signal.addEventListener('abort', () => hls.destroy(), {once:true});
    hls.on(Hls.Events.MANIFEST_PARSED, (_: Loose, {levels}: Loose) => {
      if (signal.aborted) return;
      if (!levels?.length) {
        onFailure({message:'配信一覧にプレビュー用の画質がありません。', kind:'schema', missing:'levels'});
        return;
      }
      let selected = 0;
      const priority = targetHeight > 0
        ? (level?: Loose) => Math.abs(level.height - targetHeight)
        : (level?: Loose) => level.averageBitrate || level.bitrate || Infinity;
      for (let index = 1; index < levels.length; index++) {
        const score = priority(levels[index]), best = priority(levels[selected]);
        if (score < best || (targetHeight === 0 && score === best && levels[index].height < levels[selected].height)) selected = index;
      }
      hls.startLevel = hls.loadLevel = selected;
      hls.startLoad(seconds);
    });
    hls.on(Hls.Events.ERROR, (_?: Loose, data?: Loose) => {
      if (!data.fatal || signal.aborted) return;
      const detail = String(data.details || '');
      const part = /manifest/i.test(detail) ? ['配信一覧','manifest'] :
        /level|audioTrack/i.test(detail) ? ['画質・音声の一覧','rendition'] :
        /key/i.test(detail) ? ['配信の鍵情報','key'] :
        /frag/i.test(detail) ? ['選んだ区間の配信データ','fragment'] : ['映像・音声の復号と再生','decoder'];
      const status = Number(data.response?.code);
      const failure = {message:part[0] + 'を読み込めませんでした。', missing:part[1]};
      if (status >= 400 && status <= 599) (failure as Loose).status = status;
      else if (/timeout/i.test(detail)) (failure as Loose).kind = 'timeout';
      else if (/parsing|incompatible/i.test(detail)) (failure as Loose).kind = 'schema';
      else if (data.type === 'networkError') (failure as Loose).kind = 'network';
      else (failure as Loose).reason = 'not supported';
      onFailure(failure);
    });
    hls.attachMedia(video);
    hls.loadSource(url);
  }
};

export {ShareHlsPreview};
