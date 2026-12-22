// 自動生成（Task1061: scripts/gen-external-types.mjs）。手で直さない。元: ../../packages/zenza/src/pocket/PocketThumbnail.ts
type FetchResponse = {
    ok: boolean;
    text?(): Promise<string>;
    json?(): Promise<unknown>;
};
type FetchFunction = (url: string, options: {
    credentials: 'include';
    timeout: number;
}) => Promise<FetchResponse>;
type ImageLike = Pick<HTMLImageElement, 'src' | 'onerror'>;
type VisibleCheck = () => boolean;
type PocketPresentationTag = {
    text: string;
    lock: boolean;
};
type PocketPresentation = {
    urls: string[];
    description: string | null;
    tags: PocketPresentationTag[] | null;
};
declare const PocketThumbnail: {
    normalize: (values: readonly unknown[]) => string[];
    metadataUrls: (thumbnail: unknown, fallback?: readonly unknown[]) => string[];
    watchUrls: (payload: unknown, requestedWatchId?: string) => string[];
    legacyUrls: (thumbnail: unknown, hasLarge?: boolean) => string[];
    install: (image: ImageLike, urls: readonly unknown[], isCurrent?: VisibleCheck) => void;
    getHighQuality: (watchId: string, fetcher: FetchFunction, hostname: string) => Promise<string[]>;
    getPresentation: (watchId: string, fetcher: FetchFunction, hostname: string) => Promise<PocketPresentation>;
};
export { PocketThumbnail };
