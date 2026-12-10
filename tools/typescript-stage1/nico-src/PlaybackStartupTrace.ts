/**
 * Canonical TypeScript source for src/PlaybackStartupTrace.js (Task1177).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules
declare const NotificationJournal: typeof import('./NotificationJournal').NotificationJournal;
declare const PlaybackInterruptionTrace: typeof import('./PlaybackInterruptionTrace').PlaybackInterruptionTrace;

const PlaybackStartupTrace = (() => {
  const nico = 'tools/typescript-stage1/nico-src/';
  const media = 'tools/typescript-stage1/hls-src/HlsVideoElement.ts';
  // Only these public identifiers may be copied into a repair report.
  const stages = new Map([
    ['open', ['再生操作の受付', nico + 'HoverMenu.ts']],
    ['player', ['プレイヤーの準備', nico + 'initializer.ts']],
    ['dialog', ['再生画面の準備', nico + 'NicoVideoPlayerDialogView.ts']],
    ['watch', ['視聴ページの動画データ取得', nico + 'VideoInfoLoader.ts']],
    ['info', ['補助情報・動画情報の確定', nico + 'VideoInfoLoader.ts']],
    ['session', ['再生セッションの作成', nico + 'VideoSessionWorker.ts']],
    ['delivery', ['配信許可・配信URLの取得', nico + 'VideoSessionWorker.ts']],
    ['source', ['映像ソースの設定', nico + 'NicoVideoPlayer.ts']],
    ['manifest', ['HLS配信リストの解析', media]],
    ['metadata', ['映像メタデータの受信', media]],
    ['frame', ['最初の映像フレームの表示', media]],
    ['decoded', ['最初の映像データのデコード', media]],
    ['progress', ['再生時刻の前進', nico + 'NicoVideoPlayer.ts']],
    ['hls-library', ['HLSライブラリの準備', media]],
    ['hls-process', ['HLSプレイヤーでの配信処理', media]],
    ['hls-decode', ['HLS配信データのデコード', media]],
    ['hls-buffer', ['再生位置に続くHLS映像データの受信', media]],
    ['media-buffer', ['再生位置に続く映像データの受信', nico + 'NicoVideoPlayer.ts']],
    ['advance', ['受信済み区間での再生時刻の前進', nico + 'NicoVideoPlayer.ts']],
    ['decode', ['映像データの読み取りとデコード', nico + 'NicoVideoPlayer.ts']],
    ['play', ['ブラウザでの再生開始', nico + 'NicoVideoPlayer.ts']]
  ]);
  const next = {
    info: 'session', session: 'delivery', delivery: 'source',
    source: 'metadata', manifest: 'metadata', metadata: 'frame'
  };
  const waitMs = 15000;
  const describe = (id?: Loose): Loose => {
    const row = stages.get(id);
    if (row) return {label:row[0],file:row[1]};
  };
  const pending = new WeakMap();
  let sequence = 0;
  function create() {
    const started = Date.now(), key = 'diag-startup-' + started.toString(36) + '-' + (++sequence).toString(36);
    let last = 'open', waiting = 'player', timer: Loose, removeMedia: Loose, closed = false, reported = false;
    let pageReceived = false, previousWait: Loose, stopInterruptions: Loose;
    const details = () => ({lastStage:last, nextStage:waiting, elapsedMs:Math.max(0,Date.now()-started)});
    const write = (reason?: Loose, outcome?: Loose, recoveryMessage = '最初の映像を確認しました') => {
      const checkpoint = outcome === 'recovered' ? previousWait : details();
      if (outcome !== 'recovered') previousWait = checkpoint;
      try {
        NotificationJournal.recordDiagnostic(key,{category:'player',source:'playback-start',level:
          outcome === 'recovered' ? 'success' : reason === 'startup-wait' ? 'warning' : 'error',
          message:outcome === 'recovered' ? recoveryMessage :
            '再生開始の修復レポート：' + describe(waiting).label,
          details:{operation:'playback-start',phase:'startup',reason,outcome,...checkpoint}});
      } catch (_: Loose) { /* Diagnostics must not affect the player. */ }
    };
    const onWait = () => {
      if (closed) return;
      if (document.hidden) {
        document.addEventListener('visibilitychange', onVisible);
        return;
      }
      reported = true;
      write('startup-wait','failed');
    };
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(onWait, waitMs);
    };
    const onVisible = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', onVisible);
      arm();
    };
    const finishStartup = () => {
      closed = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',onVisible);
      removeMedia?.();
      removeMedia = undefined;
    };
    const cancel = () => {
      finishStartup();
      stopInterruptions?.();
      stopInterruptions = undefined;
    };
    const mark = (stage?: Loose) => {
      if (closed || !stages.has(stage)) return;
      if (stage === 'frame' || stage === 'decoded') {
        // Preserve the failed checkpoint in the journal's recovery entry.
        if (reported) write('startup-wait','recovered');
        finishStartup();
        return;
      }
      if (stage === 'watch') {
        if (pageReceived || !['player','dialog','watch'].includes(waiting)) return;
        pageReceived = true;
        if (waiting === 'watch') waiting = 'info';
      } else if (stage === 'player') waiting = 'dialog';
      else if (stage === 'dialog') waiting = pageReceived ? 'info' : 'watch';
      else if (stage === 'manifest' && waiting !== 'manifest') return;
      else if (stage === 'metadata' && !['manifest','metadata'].includes(waiting)) return;
      else waiting = (next as Loose)[stage] || waiting;
      last = stage;
      if (reported) arm();
    };
    const fail = (reason = 'startup-error', at?: Loose) => {
      if (closed) return;
      if (stages.has(at)) waiting = at;
      const checkpoint = details();
      write(reason,'failed');
      finishStartup();
      return {...checkpoint, phase:'startup', reason};
    };
    const failMedia = (error?: Loose) => {
      const failure = PlaybackInterruptionTrace.classifyError(error, waiting);
      return fail(failure?.reason, failure?.stage);
    };
    const observeMedia = (wrapper?: Loose, expectPlayback = true) => {
      if (closed || !wrapper) return;
      removeMedia?.();
      mark('source');
      if (wrapper.playerMode === 'HLS-JS') waiting = 'manifest';
      const video = wrapper.drawableElement || wrapper;
      if (typeof video.addEventListener !== 'function') return;
      stopInterruptions?.();
      stopInterruptions = PlaybackInterruptionTrace.observe(wrapper);
      let frame: Loose;
      let canObserveFrame = typeof video.requestVideoFrameCallback === 'function';
      const metadata = () => {
        if (video.readyState < 1) return;
        mark('metadata');
        if (!expectPlayback && video.paused) {
          if (reported) write('startup-wait', 'recovered', '動画の準備ができました（手動再生待ち）');
          finishStartup();
        }
      };
      const decoded = () => {
        if (!canObserveFrame && video.readyState >= 2 && video.videoWidth > 0) mark('decoded');
      };
      const readiness = (event?: Loose) => {if (event.detail?.stage === 'manifestReady') mark('manifest');};
      wrapper.addEventListener('zenza-readiness',readiness);
      video.addEventListener('loadedmetadata',metadata);
      video.addEventListener('loadeddata',decoded);
      removeMedia = () => {
        wrapper.removeEventListener('zenza-readiness',readiness);
        video.removeEventListener('loadedmetadata',metadata);
        video.removeEventListener('loadeddata',decoded);
        if (frame !== undefined) video.cancelVideoFrameCallback?.(frame);
      };
      if (canObserveFrame) {
        try { frame = video.requestVideoFrameCallback(() => mark('frame')); }
        catch (_: Loose) { canObserveFrame = false; }
      }
    };
    arm();
    return {mark,fail,failMedia,cancel,observeMedia};
  }
  const reserve = (intent?: Loose) => {
    pending.get(intent)?.cancel();
    const trace = create();
    pending.set(intent, trace);
    return trace;
  };
  const abandon = (intent?: Loose, failed = false) => {
    const trace=pending.get(intent);
    pending.delete(intent);
    if (failed) trace?.fail(); else trace?.cancel();
  };
  const adopt = (intent?: Loose) => {
    const trace=pending.get(intent) || create();
    pending.delete(intent);
    trace.mark('player');
    return trace;
  };
  return {reserve,adopt,abandon,describe};
})();

export {PlaybackStartupTrace};
