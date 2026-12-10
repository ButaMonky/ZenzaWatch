/**
 * Canonical TypeScript source for src/ShareHlsClipSource.js (Task1177).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules
declare const RequestDiagnostics: typeof import('./RequestDiagnostics').RequestDiagnostics;

// Build a finite, in-memory view of the selected interval. Only resources named
// by this view are opened by the converter. The player's currentTime is untouched.
const ShareHlsClipSource = (() => {
  const hosts = new Set(['delivery.domand.nicovideo.jp', 'asset.domand.nicovideo.jp']);
  const unsupported = () => Object.assign(new Error('この配信形式の区間を直接処理できません。'), {kind:'schema',missing:'playlist'});
  function checkEncryption(tag?: Loose) {
    const {METHOD, URI, KEYFORMAT} = attributes(tag);
    if (METHOD === 'NONE' || (METHOD === 'AES-128' && URI && (!KEYFORMAT || KEYFORMAT === 'identity'))) return;
    throw Object.assign(new Error('この配信の保護形式には、端末での直接書き出しが対応していません。'), {
      reason:'not supported', missing:'playlist.encryptionMethod', clipProtected:true
    });
  }
  const resolve = (value?: Loose, base?: Loose) => {
    const url = new URL(value, base);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !hosts.has(url.hostname)) throw unsupported();
    return url.href;
  };
  function accepts(value?: Loose) {
    try { return typeof value === 'string' && /\.m3u8$/i.test(new URL((resolve as Loose)(value)).pathname); }
    catch (_: Loose) { return false; }
  }
  function attributes(tag?: Loose) {
    return Object.fromEntries([...tag.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)]
      .map(([,key,value]) => [key,value.replace(/^"|"$/g,'')]));
  }
  const linesOf = (text?: Loose) => {
    const lines = text.trim().split(/\r?\n/).map((line?: Loose) => line.trim()).filter(Boolean);
    if (lines[0] !== '#EXTM3U') throw unsupported();
    return lines;
  };
  function chooseVariants(lines?: Loose, height?: Loose, root?: Loose, wantAlternative?: Loose, renditionUrl?: Loose) {
    const variants = [], audio: Loose = [];
    for (const [i, tag] of lines.entries()) {
      const a = attributes(tag);
      if (tag.startsWith('#EXT-X-MEDIA:') && a.TYPE === 'AUDIO') audio.push({tag,a});
      if (tag.startsWith('#EXT-X-STREAM-INF:') && lines[i+1] && !lines[i+1].startsWith('#')) {
        variants.push({tag,a,path:lines[i+1],height:Number(a.RESOLUTION?.split('x')[1]) || 0});
      }
    }
    if (!variants.length) return [];
    // Compare only playlists advertised by this master. The active URI may distinguish equal-size encodes.
    const playing = renditionUrl && variants.find(choice => {
      try { return resolve(choice.path,root) === renditionUrl; }
      catch (_: Loose) { return false; }
    });
    // Match the visible picture size when several permitted quality levels exist.
    const bitrate = (v?: Loose) => Number(v.a['AVERAGE-BANDWIDTH']) || Number(v.a.BANDWIDTH) || Infinity;
    if (height > 0) {
      const below = variants.filter(v => v.height > 0 && v.height <= height);
      if (below.length) variants.splice(0,variants.length,...below);
      variants.sort((a,b) => Math.abs(a.height-height) - Math.abs(b.height-height) || bitrate(b)-bitrate(a));
    } else {
      // Some legacy low-resolution renditions use more bytes than a newer 360p encode.
      variants.sort((a,b) => bitrate(a)-bitrate(b) || a.height-b.height);
    }
    function rendition(choice?: Loose) {
      const group = audio.filter((track?: Loose) => track.a['GROUP-ID'] === choice.a.AUDIO);
      const track = group.find((track?: Loose) => track.a.DEFAULT === 'YES') || group[0];
      if (choice.a.AUDIO && !track) throw unsupported();
      return {choice,track,videoUrl:resolve(choice.path,root),audioUrl:track?.a.URI ? resolve(track.a.URI,root) : null};
    }
    const primary = rendition(playing || variants[0]);
    const resolution = primary.choice.a.RESOLUTION;
    if (wantAlternative && /^\d+x\d+$/i.test(resolution)) {
      for (const choice of variants) {
        if (choice === primary.choice || choice.a.RESOLUTION !== resolution) continue;
        let other;
        try { other = rendition(choice); }
        catch (_: Loose) { continue; } // A malformed optional rendition does not invalidate the selected one.
        if (other.videoUrl !== primary.videoUrl || other.audioUrl !== primary.audioUrl) return [primary,other];
      }
    }
    return [primary];
  }
  function windowPlaylist(lines?: Loose, base?: Loose, from?: Loose, to?: Loose, resources?: Loose) {
    if (!lines.includes('#EXT-X-ENDLIST') || lines.some((line?: Loose) => /^#EXT-X-(?:BYTERANGE|DISCONTINUITY(?:$|:)|GAP|SKIP|PART:)/.test(line))) throw unsupported();
    let sequence = 0, index = 0, position = 0, duration, map, key = '#EXT-X-KEY:METHOD=NONE';
    let previousMap, previousKey: Loose, count = 0;
    const result = ['#EXTM3U','#EXT-X-VERSION:6',lines.find((line?: Loose) => line.startsWith('#EXT-X-TARGETDURATION:')) || '#EXT-X-TARGETDURATION:10','#EXT-X-PLAYLIST-TYPE:VOD'];
    function resource(path?: Loose) {
      const url = resolve(path,base);
      resources.add(url);
      return url;
    }
    function withResource(tag?: Loose) {
      if (!tag.includes('URI=')) return tag;
      if (!/URI="[^"]+"/.test(tag)) throw unsupported();
      return tag.replace(/URI="([^"]+)"/, (_?: Loose,path?: Loose) => 'URI="' + resource(path) + '"');
    }
    function emitKey(tag?: Loose) {
      if (tag !== previousKey) {
        checkEncryption(tag);
        result.push(withResource(tag));
      }
      previousKey = tag;
    }
    for (const line of lines) {
      if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) sequence = Number(line.split(':')[1]);
      else if (line.startsWith('#EXT-X-KEY:')) {
        key = line;
      } else if (line.startsWith('#EXT-X-MAP:')) {
        if (attributes(line).BYTERANGE) throw unsupported();
        map = {tag:line,key};
      } else if (line.startsWith('#EXTINF:')) duration = Number(line.slice(8).split(',')[0]);
      else if (!line.startsWith('#')) {
        if (!(Number.isFinite(duration) && duration! > 0 && Number.isSafeInteger(sequence + index))) throw unsupported();
        if (position < to && position + duration! > from) {
          if (!count++) {
            result.push('#EXT-X-MEDIA-SEQUENCE:' + (sequence+index),
              '#EXT-X-PROGRAM-DATE-TIME:' + new Date(Math.round(position*1000)).toISOString());
          }
          if (map && map !== previousMap) {
            emitKey(map.key);
            result.push(withResource(map.tag));
            previousMap = map;
          }
          emitKey(key);
          result.push('#EXTINF:' + duration + ',',resource(line));
        }
        position += duration!;
        index++;
        duration = undefined;
      }
    }
    if (!count || position + 0.1 < to) throw unsupported();
    return result.concat('#EXT-X-ENDLIST').join('\n');
  }
  async function create(media: Loose, {url,height,renditionUrl,cache,videoOnly = false}: Loose, from?: Loose, to?: Loose, signal = new AbortController().signal, onAlternative?: Loose) {
    const root = (resolve as Loose)(url);
    let resourceFailure: Loose;
    async function request(path?: Loose, text = false) {
      signal.throwIfAborted();
      const controller = new AbortController();
      const abort = () => controller.abort(signal.reason);
      signal.addEventListener('abort',abort,{once:true});
      const timeout = setTimeout(() => controller.abort(new DOMException('配信データの受信が時間切れになりました。','TimeoutError')),30000);
      try {
        const response = await fetch(path,{credentials:'include',mode:'cors',redirect:'error',signal:controller.signal});
        if (!response.ok) {
          const message = response.status === 401 || response.status === 403
            ? '配信サーバーが、この視聴セッションからの取得を許可しませんでした。'
            : '配信サーバーからデータを取得できませんでした。';
          throw Object.assign(new Error(message), {status:response.status});
        }
        return text ? await response.text() : await response.arrayBuffer();
      } catch (error: Loose) {
        if (signal.aborted || error.status || error.name === 'TimeoutError') throw error;
        throw Object.assign(new Error(text
          ? 'クリップ用の配信一覧を読み込めませんでした。通知履歴で通信結果を確認できます。'
          : '選択区間の映像・音声データを読み込めませんでした。通知履歴で通信結果を確認できます。'), {kind:'network'});
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener('abort',abort);
      }
    }
    // Candidates can share their video playlist and differ only in audio.
    const playlistReads = new Map();
    const read = (path?: Loose) => {
      if (!playlistReads.has(path)) playlistReads.set(path,request(path,true).then(linesOf));
      return playlistReads.get(path);
    };
    const diagnostics = (op?: Loose, phase?: Loose) => RequestDiagnostics.begin(op, videoOnly ? 'thumbnail' : 'export', phase, () => !signal.aborted);
    async function open(variant?: Loose, mediaLines?: Loose, playlist?: Loose) {
      const resources = new Set(), lists = new Map();
      let entry = root;
      try {
        signal.throwIfAborted();
        if (!variant) {
          lists.set(root,windowPlaylist(mediaLines,root,from,to,resources));
        } else {
          const {choice,track,videoUrl,audioUrl} = variant;
          if (videoOnly) entry = videoUrl;
          else {
            const master = ['#EXTM3U','#EXT-X-VERSION:6'];
            if (track) master.push(audioUrl ? track.tag.replace(/URI="[^"]+"/,() => 'URI="' + audioUrl + '"') : track.tag);
            master.push(choice.tag,videoUrl);
            lists.set(root,master.join('\n'));
          }
          const paths = new Set([videoUrl]);
          if (!videoOnly && audioUrl) paths.add(audioUrl);
          await Promise.all([...paths].map(async path => {
            lists.set(path,windowPlaylist(await read(path),path,from,to,resources));
          }));
        }
        playlist.success();
      } catch (error: Loose) {
        playlist.failure(error.status || error.kind || error.clipProtected || error.name === 'TimeoutError' ? error : {kind:'network'});
        throw error;
      }
      const source = new media.CustomPathedSource(entry,async ({path}: Loose) => {
        signal.throwIfAborted();
        if (lists.has(path)) return new media.BufferSource(new TextEncoder().encode(lists.get(path)));
        if (!resources.has(path)) throw unsupported();
        const cached = cache?.get(path);
        if (cached) return new media.BlobSource(cached);
        // Parallel audio/video requests must each report failures, even when both arrive together.
        try {
          const bytes = await request(path);
          cache?.put(path,bytes);
          diagnostics('clip-segment','transport').success();
          return new media.BufferSource(bytes);
        } catch (error: Loose) {
          resourceFailure = error;
          diagnostics('clip-segment','transport').failure(error.status || error.name === 'TimeoutError' ? error : {kind:'network'});
          throw error;
        }
      });
      return new media.Input({source,formats:media.HLS_FORMATS});
    }
    const playlist = diagnostics('clip-playlist','response');
    let lines, selected, alternative;
    try {
      lines = await read(root);
      [selected,alternative] = chooseVariants(lines,height,root,!!onAlternative && !videoOnly,renditionUrl);
    } catch (error: Loose) {
      playlist.failure(error.status || error.kind || error.name === 'TimeoutError' ? error : {kind:'network'});
      throw error;
    }
    const input = await open(selected,lines,playlist);
    if (alternative) onAlternative(() => {
      if (resourceFailure) throw resourceFailure;
      signal.throwIfAborted();
      return open(alternative,null,diagnostics('clip-playlist','response'));
    });
    return input;
  }
  return {accepts,create};
})();

export {ShareHlsClipSource};
