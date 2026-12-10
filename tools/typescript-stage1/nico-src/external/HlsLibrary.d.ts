// 自動生成（Task1061: scripts/gen-external-types.mjs）。手で直さない。元: hls-src/HlsLibrary.ts
/** One owner for the pinned playback library. No network until load(). */
interface HlsLibraryConstructor {
    isSupported(): boolean;
    [key: string]: unknown;
}
declare const HlsLibrary: {
    version: string;
    url: string;
    load: (timeoutMs?: number) => Promise<HlsLibraryConstructor>;
};
export { HlsLibrary };
