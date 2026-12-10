// 自動生成（Task1061: scripts/gen-external-types.mjs）。手で直さない。元: ../../packages/zenza/src/pocket/PocketCardMetadataLoader.ts
export type PocketCardOwner = Readonly<{
    type: 'user' | 'channel';
    id: string;
    name: string;
    icon: string;
    url: string;
}>;
type ThumbnailField = 'ogp' | 'player' | 'large' | 'largeUrl' | 'middle' | 'middleUrl' | 'normal' | 'url';
export type PocketCardThumbnail = Partial<Record<ThumbnailField, string>>;
export type PocketCardMetadata = Readonly<{
    videoId: string;
    likeCount: number | null;
    owner: PocketCardOwner | null;
    thumbnail: PocketCardThumbnail | null;
}>;
type PocketFetchOptions = Readonly<{
    credentials: 'omit';
    timeout: number;
    headers: Readonly<Record<string, string>>;
}>;
type PocketFetchResponse = {
    ok: boolean;
    status?: number;
    json(): Promise<unknown>;
};
export type PocketFetcher = (url: string, options: PocketFetchOptions) => Promise<PocketFetchResponse>;
declare const PocketCardMetadataLoader: {
    load: (watchId: unknown, fetcher?: PocketFetcher) => Promise<PocketCardMetadata | null>;
    parse: (payload: unknown, requestedId: string) => PocketCardMetadata | null;
    normalizeOwner: (raw: unknown) => PocketCardOwner | null;
    validLike: (n: unknown) => n is number;
};
export { PocketCardMetadataLoader };
