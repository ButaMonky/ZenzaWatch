// 自動生成（Task1061: scripts/gen-external-types.mjs）。手で直さない。元: p12-src/ManualBookmarkPanel.ts
/**
 * P12-03 optional standalone manual bookmark panel.
 * Never takes ownership of the native seekbar or automatic resume markers.
 */
import type { ManualBookmarkPanelSnapshot } from './ManualBookmarkSession.ts';
import { ManualBookmarkSession } from './ManualBookmarkSession.ts';
import type { ManualBookmark } from './ManualBookmarkPolicy.ts';
export interface ManualBookmarkLibraryEntry {
    videoId: string;
    title: string;
    duration: number;
    updatedAt: number;
    automaticTime: number | null;
    bookmarks: readonly ManualBookmark[];
    thumbnailUrl?: string;
    viewedAt?: number;
    /** まとめて取った情報。取れていない項目は無い。 */
    viewCount?: number;
    commentCount?: number;
    mylistCount?: number;
    likeCount?: number;
    registeredAt?: number;
    ownerName?: string;
    liked?: boolean;
    unavailable?: boolean;
}
export type ManualBookmarkLibraryLayout = 'side' | 'list' | 'table' | 'cards';
export interface ManualBookmarkPanelDependencies {
    libraryAppearance?: () => {
        showVideoThumbnails: boolean;
        showScenePreviews: boolean;
        thumbnailWidth: number;
        titleFontSize: number;
        titleLines: number;
        showStats?: boolean;
        layout?: string;
        sort?: string;
        panelWidth?: number;
    };
    /** 一覧の配置（layout）と並べ替え（sort）を覚える。 */
    saveLibraryPreference?: (key: 'layout' | 'sort', value: string) => void;
    automaticViewedAt?: () => number | null;
    setRecordingEnabled?: (enabled: boolean) => void;
    createVideoThumbnail?: (host: HTMLElement, video: ManualBookmarkLibraryEntry) => () => void;
    createScenePreview?: (host: HTMLElement, videoId: string, time: number) => () => void;
    loadLibrary?: () => Promise<readonly ManualBookmarkLibraryEntry[]>;
    /** 再生数などをまとめて取り、届いた分を足した一覧を update へ渡す。 */
    refreshLibrary?: (rows: readonly ManualBookmarkLibraryEntry[], update: (rows: readonly ManualBookmarkLibraryEntry[]) => void) => void;
    /** 保存一覧に出ている動画をまとめてプレイリストへ送るボタンを置く。戻り値で片付ける。 */
    mountLibrarySend?: (host: HTMLElement, videos: () => readonly ManualBookmarkLibraryEntry[]) => () => void;
    openLibraryPosition?: (videoId: string, time: number, endTime?: number) => void;
    editLibraryBookmark?: (videoId: string, id: string, changes: {
        time: number;
        endTime?: number;
        label: string;
    }, duration: number) => Promise<void>;
    deleteLibraryBookmark?: (videoId: string, id: string, duration: number) => Promise<void>;
    editLibraryAutomatic?: (videoId: string, time: number, duration: number) => Promise<void>;
    deleteLibraryAutomatic?: (videoId: string) => Promise<void>;
    onRepeatRangeChange?: (range: {
        a: number | null;
        b: number | null;
        active: boolean;
    } | null) => void;
    currentVideoId: () => string | null | undefined;
    currentTime: () => number;
    timestamp: () => number;
    newId: () => string;
    seek: (seconds: number) => void;
    duration?: () => number;
    automaticTime?: () => number | null;
    editAutomatic?: (seconds: number) => Promise<boolean>;
    deleteAutomatic?: () => Promise<boolean>;
    recordingEnabled?: () => boolean;
    repeatEnabled?: () => boolean;
    repeatState?: (active: boolean) => void;
    /** Read-only feed for the seekbar owner; never manipulates native seek DOM. */
    onBookmarksChange?: (snapshot: ManualBookmarkPanelSnapshot) => void;
}
export declare class ManualBookmarkPanel {
    private readonly root;
    private readonly session;
    private readonly deps;
    private readonly unsubscribe;
    private disposed;
    private last;
    private readonly clickHandler;
    private readonly keyHandler;
    private readonly inputHandler;
    private addDraftRevision;
    private pointDrafts;
    private loop;
    /** Persist an AB seek failure across dock redraws, but never across videos. */
    private loopFailureNotice;
    private awaitingLoopSeek;
    private pointGeneration;
    private pointBusyRequest;
    private automaticDraftDirty;
    private automaticDraftRevision;
    private activeTab;
    private visible;
    private previewLeases;
    private previewLeaseKeys;
    private previewCandidates;
    private previewObserver;
    private previewObserved;
    private library;
    private libraryGeneration;
    private libraryRows;
    private libraryStatus;
    private librarySearch;
    private libraryFilter;
    private libraryVirtual;
    /** 配置。side は操作を左に置き、一覧を2列にする。 */
    private static readonly LAYOUTS;
    private static readonly UNITS;
    /** 並べ替えの項目。値が無い動画は、どちら向きでも最後に置く。 */
    private static readonly SORTS;
    private static readonly STATS;
    private static readonly COLUMNS;
    private libraryLayout;
    private librarySort;
    private librarySortAsc;
    private libraryColumns;
    /** 今の画面を作った時の設定。 */
    private libraryDrawn;
    /** 編集の途中に届いた情報を、編集が終わってから画面に出す。 */
    private libraryStale;
    private libraryResize;
    /** 長さの分からない動画は、保存側がとても大きい値を入れている。 */
    private static lengthOf;
    private static formatCount;
    private static formatDay;
    /** 同じ値どうしは、元の並び（更新が新しい順）を保つ。 */
    static sortLibrary(rows: readonly ManualBookmarkLibraryEntry[], key: string, asc: boolean): ManualBookmarkLibraryEntry[];
    private videoThumbnailLeases;
    private libraryShown;
    private disposeLibrarySend;
    private libraryResetScroll;
    private libraryDrafts;
    private expandedVideos;
    private readonly changeHandler;
    setVisible(visible: boolean): void;
    private clearPreviews;
    private preview;
    private previewEligible;
    private fillPreviewLeases;
    private refreshPreviews;
    setRepeatRange(a: number, b: number, activate?: boolean): boolean;
    private selectTab;
    get isRepeating(): boolean;
    refreshPreferences(): void;
    private static formatTime;
    static parseTime(value: string): number | null;
    private loopSeekRequestedAt;
    private loopSeekAttempts;
    private resetLoopSeek;
    private stopLoopAfterSeekFailure;
    stopUnresponsiveRepeat(): void;
    private issueLoopSeek;
    /** Called by the real media clock. No timer and no forced play on pause. */
    tick(time: number, paused: boolean, seeking: boolean): boolean;
    /** A seek event is not proof of landing: verify the current interval and clock. */
    acknowledgeLoopSeek(time: number): void;
    repeatAtEnd(): boolean;
    private pointButton;
    private pointField;
    private pointSection;
    private renderPointControls;
    private pointMessage;
    private updateLoopDisplay;
    private updatePointBusyControls;
    private pointAction;
    constructor(root: HTMLElement, session: ManualBookmarkSession, deps: ManualBookmarkPanelDependencies);
    private ownsVideo;
    private button;
    private render;
    private onClick;
    private captureLibraryDrafts;
    private libraryButton;
    private loadLibrary;
    /** 届いた情報を画面に出す。編集・保存の途中なら、終わるまで待つ。 */
    private showStaleLibrary;
    private libraryLook;
    private libraryScroller;
    private libraryChoices;
    private librarySortOf;
    private saveLibraryPreference;
    private chooseLibrarySort;
    /** 配置・並べ替えの表示を、今の状態に合わせる。 */
    private updateLibraryControls;
    /** パネルの大きさに合わせて、操作の置き場所と列の数を決める。変わった時は true。 */
    private measureLibrary;
    private libraryNumber;
    /** 並べ方が変わっても、見ていた動画の近くを出し続ける。 */
    private arrangeLibrary;
    /** 一覧の上に重なったまま残る操作の高さ。 */
    private libraryInset;
    private renderLibrary;
    private renderLibraryGroups;
    private releaseVideoThumbnails;
    private renderLibraryGroup;
    /** 右クリックで URL のコピーや新しいタブを選べるようにする。普通に押した時は、今まで通り行を開く・閉じる（onClick）。 */
    private libraryLink;
    private libraryStats;
    /** 表の数字の列。 */
    private libraryCells;
    /** 保存した位置へ、項目を開かずに飛べるボタン。 */
    private libraryChips;
    private viewedDate;
    private libraryRow;
    private libraryBusyRequest;
    private libraryAction;
    dispose(): void;
}
