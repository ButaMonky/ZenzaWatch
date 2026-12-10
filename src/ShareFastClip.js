import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';
import {ShareHlsClipSource} from './ShareHlsClipSource';
import {ShareClipPreferences} from './ShareClipPreferences';
// GENERATED FROM tools/typescript-stage1/nico-src/ShareFastClip.ts (Task1177). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require RequestDiagnostics
//@require ShareHlsClipSource
//@require ShareClipPreferences
const ShareFastClip = (() => {
    // Mediabunny 1.66.1, MPL-2.0. https://github.com/Vanilagy/mediabunny/tree/v1.66.1
    const moduleUrl = 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.1/dist/bundles/mediabunny.min.mjs';
    const digest = '19062c195ea4d32bc4eefd3a7254ae0e8a901bc0607ac3a0174013e165980498';
    let library;
    async function load() {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        const diagnostic = typeof RequestDiagnostics === 'undefined' ? null :
            RequestDiagnostics.begin('clip-library', 'mediabunny', 'response');
        let failure = { kind: 'network' };
        let url;
        try {
            const response = await fetch(moduleUrl, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal });
            if (!response.ok) {
                failure = { status: response.status };
                throw Error('変換ライブラリを取得できません。');
            }
            const bytes = await response.arrayBuffer();
            failure = { kind: 'module-load' };
            const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
            if (Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') !== digest) {
                failure = { kind: 'integrity' };
                throw Error('変換ライブラリを検証できません。');
            }
            url = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
            const module = await import(url);
            diagnostic?.success();
            return module;
        }
        catch (error) {
            diagnostic?.failure(controller.signal.aborted ? { kind: 'timeout' } : failure);
            throw error;
        }
        finally {
            clearTimeout(timeout);
            if (url)
                URL.revokeObjectURL(url);
        }
    }
    function getLibrary() {
        if (!library)
            library = load().catch(error => { library = null; throw error; });
        return library;
    }
    // A regular fast-start MP4 patches the reserved index after encoding. Keep seekable
    // Blob parts so this last write does not require a second full-size JS buffer.
    function mp4Destination(media) {
        const pageSize = 2 ** 20, pages = [];
        const emptyPage = new Blob([new Uint8Array(pageSize)]);
        let length = 0;
        const stream = new WritableStream({ write({ position, data }) {
                length = Math.max(length, position + data.byteLength);
                for (let i = 0; i < data.byteLength;) {
                    const index = Math.floor((position + i) / pageSize), offset = (position + i) % pageSize;
                    const count = Math.min(pageSize - offset, data.byteLength - i);
                    const page = pages[index] || emptyPage;
                    pages[index] = new Blob([page.slice(0, offset), data.subarray(i, i + count), page.slice(offset + count)]);
                    i += count;
                }
            } });
        return { target: new media.StreamTarget(stream, { chunked: true, chunkSize: pageSize }),
            finish: () => new Blob(Array.from(pages, page => page || emptyPage)).slice(0, length, 'video/mp4') };
    }
    async function checkOutput(file, duration, signal) {
        signal.throwIfAborted();
        const invalid = new Error('作成した動画の映像と長さを確認できませんでした。');
        if (!file.size || !Number.isFinite(duration) || duration <= 0)
            throw invalid;
        const media = await getLibrary();
        signal.throwIfAborted();
        const input = new media.Input({ source: new media.BlobSource(file), formats: [file.type === 'video/mp4' ? media.MP4 : media.WEBM] });
        const dispose = () => input.dispose();
        signal.addEventListener('abort', dispose, { once: true });
        try {
            const video = await input.getPrimaryVideoTrack();
            if (!video)
                throw invalid;
            // Inspect the exported bytes directly. Hidden tabs can defer HTMLVideoElement metadata
            // indefinitely even when the muxed file, its video packets and timestamps are valid.
            const [width, height, packet, end] = await Promise.all([video.getDisplayWidth(), video.getDisplayHeight(),
                new media.EncodedPacketSink(video).getFirstPacket(), input.computeDuration()]);
            if (!(width > 0 && height > 0 && packet?.data.byteLength > 0 && Number.isFinite(end) && end > 0 &&
                Math.abs(end - duration) <= 0.15))
                throw invalid;
        }
        catch (_) {
            signal.throwIfAborted();
            throw invalid;
        }
        finally {
            signal.removeEventListener('abort', dispose);
            dispose();
        }
    }
    async function makeThumbnails(hls, times, signal) {
        if (!times.length || !times.every((t) => Number.isFinite(t) && t >= 0))
            return [];
        signal.throwIfAborted();
        const media = await getLibrary();
        const input = await ShareHlsClipSource.create(media, { ...hls, videoOnly: true }, Math.min(...times), Math.max(...times) + 0.0001, signal);
        try {
            const track = await input.getPrimaryVideoTrack();
            if (!track)
                return [];
            const height = Math.max(1, Math.min(await track.getDisplayHeight(), hls.height || 90));
            const sink = new media.CanvasSink(track, { height });
            const tiles = [];
            for await (const frame of sink.canvasesAtTimestamps(times)) {
                signal.throwIfAborted();
                tiles.push(frame?.canvas || null);
            }
            return tiles;
        }
        finally {
            input.dispose();
        }
    }
    async function convert({ blob, hls, from, to, signal, onProgress, onStage, drawFrame, comments = false, maxHeight }) {
        if ((!hls && !(blob instanceof Blob)) || !Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from)
            throw Error('元ファイルまたは指定範囲が無効です。');
        signal?.throwIfAborted();
        onStage?.('library');
        const media = await getLibrary();
        signal?.throwIfAborted();
        onStage?.('source');
        let openAlternative;
        const input = hls ? await ShareHlsClipSource.create(media, hls, from, to, signal, (open) => { openAlternative = open; }) :
            new media.Input({ source: new media.BlobSource(blob), formats: [media.MP4, media.QTFF, media.MATROSKA, media.WEBM] });
        const diagnostic = typeof RequestDiagnostics === 'undefined' ? null :
            RequestDiagnostics.begin('clip-conversion', hls ? 'hls' : 'file', 'session', () => !signal?.aborted);
        let step = 'input.tracks';
        async function encode(input) {
            step = 'input.tracks';
            let conversion, cancellation;
            const cancel = () => {
                if (conversion && !cancellation)
                    cancellation = conversion.cancel().catch(() => { });
                return cancellation;
            };
            try {
                const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
                if (!video)
                    throw Error('元ファイルに映像がありません。');
                let finish;
                const videoOptions = {};
                if (maxHeight && !drawFrame && await video.getDisplayHeight() > maxHeight)
                    videoOptions.height = maxHeight;
                if (drawFrame) {
                    const [w, h] = await Promise.all([video.getDisplayWidth(), video.getDisplayHeight()]);
                    // The overlay moves independently of the number of distinct source pictures.
                    const { averagePacketRate } = await video.computePacketStats(32);
                    if (comments && averagePacketRate < 29.9)
                        videoOptions.frameRate = 30;
                    const { width, height } = ShareClipPreferences.outputDimensions(w, h, maxHeight);
                    const fps = videoOptions.frameRate || (Number.isFinite(averagePacketRate) && averagePacketRate > 0 ? averagePacketRate : 30);
                    videoOptions.quality = new media.Quality({ bitrate: ShareClipPreferences.compositeVideoBitrate(width, height, fps, to - from) });
                    const image = document.createElement('canvas'), frame = document.createElement('canvas');
                    image.width = frame.width = width;
                    image.height = frame.height = height;
                    const sourceCtx = image.getContext('2d'), frameCtx = frame.getContext('2d');
                    Object.assign(videoOptions, { processedWidth: width, processedHeight: height, allowTransformationMetadata: false,
                        process(sample) {
                            signal?.throwIfAborted();
                            sample.draw(sourceCtx, 0, 0, width, height);
                            if (drawFrame(frameCtx, width, height, image, from + sample.timestamp) !== true)
                                throw Error('フレームを合成できません。');
                            return frame;
                        } });
                }
                // H.264/AAC MP4 is preferred for X. Browsers without an AAC or H.264 encoder (Linux Chrome, some Firefox builds)
                // get a WebM from the same fast path instead of falling back to real-time recording.
                step = 'output.codecs';
                for (const plan of [{ type: 'video/mp4', video: 'avc', audio: 'aac' }, { type: 'video/webm', video: 'vp9', audio: 'opus' }, { type: 'video/webm', video: 'vp8', audio: 'opus' }]) {
                    signal?.throwIfAborted();
                    const mp4 = plan.type === 'video/mp4';
                    // WebM is buffered so the muxer can write its duration and cues; an append-only WebM has no duration.
                    const destination = mp4 ? mp4Destination(media) : null;
                    const target = destination?.target || new media.BufferTarget();
                    const format = mp4 ? new media.Mp4OutputFormat({ fastStart: 'reserve' }) : new media.WebMOutputFormat();
                    const output = new media.Output({ format, target });
                    const candidate = await media.Conversion.init({ input, output, tracks: 'primary', trim: { start: from, end: to },
                        copy: { mode: 'preferred', shiftTolerance: 0, boundaryTolerance: 0, boundaryPolicy: 'shrink' },
                        video: { ...videoOptions, codec: plan.video }, audio: { codec: plan.audio }, tags: {}, showWarnings: false });
                    if (candidate.isValid && candidate.utilizedTracks.includes(video) && (!audio || candidate.utilizedTracks.includes(audio))) {
                        conversion = candidate;
                        finish = destination?.finish || (() => new Blob([target.buffer], { type: plan.type }));
                        break;
                    }
                }
                if (!conversion)
                    throw Error('この端末で元の映像・音声を変換できません。');
                signal?.throwIfAborted();
                signal?.addEventListener('abort', cancel, { once: true });
                conversion.onProgress = onProgress;
                step = 'output.encode';
                onStage?.('encoding');
                await conversion.execute();
                signal?.throwIfAborted();
                const result = finish();
                if (!result.size)
                    throw Error('映像を書き出せませんでした。');
                diagnostic?.success();
                return result;
            }
            catch (error) {
                await cancel();
                throw error;
            }
            finally {
                signal?.removeEventListener('abort', cancel);
                input.dispose();
            }
        }
        try {
            try {
                return await encode(input);
            }
            catch (error) {
                if (!openAlternative || error.name !== 'UnsupportedInputFormatError')
                    throw error;
                signal?.throwIfAborted();
                // Try a distinct stream pair at the same resolution from this master.
                onStage?.('source');
                return await encode(await openAlternative());
            }
        }
        catch (error) {
            if (signal?.aborted || error.name === 'AbortError')
                throw error;
            // Segment/playlist requests emit a separate failure with their HTTP status.
            if (error.kind === 'network' || error.status || error.name === 'TimeoutError' || error.clipProtected)
                throw error;
            // HLS can advertise the codecs in its master playlist. The converter only
            // inspects the actual segment format later, while initializing or encoding.
            if (error.name === 'UnsupportedInputFormatError')
                step = hls ? 'input.segmentFormat' : 'input.tracks';
            const invalidSegment = hls && error.message === 'Invalid PKCS#7 padding. Incorrect key or corrupted data.';
            if (invalidSegment)
                step = 'input.segmentIntegrity';
            diagnostic?.failure(invalidSegment ? { kind: 'integrity', missing: step } : { reason: 'not supported', missing: step });
            const explanation = {
                'input.tracks': '元の映像・音声の形式を変換ライブラリで読み取れませんでした。',
                'input.segmentFormat': '配信一覧を取得しましたが、選択区間の映像・音声データを変換ライブラリで読み取れませんでした。',
                'input.segmentIntegrity': '選択区間の配信データを検証できなかったため、直接書き出しを中止しました。',
                'output.codecs': 'この端末で利用できる映像・音声の書き出し形式が見つかりませんでした。',
                'output.encode': '選択区間の映像・音声を書き出している途中で変換に失敗しました。'
            };
            const message = new Error(explanation[step] + ' 通知履歴の「クリップの映像・音声変換」で修正箇所を確認できます。');
            if (step === 'input.segmentFormat')
                message.clipInputUnsupported = true;
            throw message;
        }
    }
    return { convert, checkOutput, makeThumbnails, acceptsHls: (url) => ShareHlsClipSource.accepts(url) };
})();
//===END===
export {
  ShareFastClip
};
