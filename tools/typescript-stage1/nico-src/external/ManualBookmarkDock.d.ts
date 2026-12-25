// 自動生成（Task1061: scripts/gen-external-types.mjs）。手で直さない。元: p12-src/ManualBookmarkDock.ts
import type { ManualBookmarkPanelDependencies } from './ManualBookmarkPanel.ts';
import { ManualBookmarkSession } from './ManualBookmarkSession.ts';
import type { ManualBookmarkActionResult } from './ManualBookmarkSession.ts';
export declare class ManualBookmarkDock {
    private readonly node;
    private panel;
    private readonly session;
    private readonly deps;
    private unsubscribeMarkers;
    private panelEvents?;
    private openEvents?;
    private disposed;
    private host;
    private readonly home;
    private resizeObserver;
    private layoutObserver;
    private bottomReference;
    private observedLayout;
    private observeLayoutChain;
    /**
     * 幅の広いパネルを置ける左右の範囲（host の中での位置）。
     * 「中」「大」ではプレイヤーと情報パネルを合わせた幅にそろえ、ほかの画面モードでは画面の端まで使う。
     */
    static playerSpan(host: HTMLElement): {
        left: number;
        right: number;
    };
    private position;
    private trigger;
    private floating;
    private closing;
    private animation;
    private cancelAnimation;
    private animate;
    toggle(host: HTMLElement, trigger?: HTMLElement | null): void;
    close(restoreFocus?: boolean): void;
    get bookmarkStatus(): string;
    get bookmarkNeedsReload(): boolean;
    get isRepeating(): boolean;
    setRepeatRange(a: number, b: number, activate?: boolean): boolean;
    repeatAtEnd(): boolean;
    stopUnresponsiveRepeat(): void;
    acknowledgeLoopSeek(time: number): void;
    refreshPreferences(): void;
    tick(time: number, paused: boolean, seeking: boolean): boolean;
    private constructor();
    private ensurePanel;
    private watchOpenPanel;
    static mount(host: HTMLElement, session: ManualBookmarkSession, deps: ManualBookmarkPanelDependencies): ManualBookmarkDock;
    get element(): HTMLElement;
    activate(videoId: string, duration: number): Promise<ManualBookmarkActionResult>;
    deactivate(): void;
    private static readonly styles;
    dispose(): void;
}
