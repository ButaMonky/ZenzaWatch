/**
 * Canonical TypeScript source for packages/zenza/src/Playlist/PlayListView.js (Task900).
 */
/**
 * Playlist items wrap raw API/storage records of several formats and are shared with
 * views and other modules that are still JS; this one documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
/** Libraries and sibling modules used by the playlist views. */
declare const dll: {lit: Loose; directives: Loose};
declare const textUtil: {secToTime(sec: number): string};
declare const cssUtil: {
  addStyle(css: string): unknown;
  registerProps(...defs: Loose[]): unknown;
  setProps(...entries: Loose[]): unknown;
  number(v: number): unknown;
  percent(v: number): unknown;
  px(v: number): unknown;
};
declare const uq: typeof import('./uQuery').uq;
declare const ClassList: (element: Element) => Loose;
declare const bounce: {time<F extends (...args: never[]) => unknown>(f: F, ms?: number): F};
declare const sleep: {idle(): Promise<unknown>};
declare const global: {emitter: Loose; debug: Loose};
declare const _: {
  debounce<F extends (...args: never[]) => unknown>(f: F, ms: number): F;
  throttle<F extends (...args: never[]) => unknown>(f: F, ms: number): F;
};
declare class Emitter {
  constructor(...args: Loose[]);
  on(name: string, callback: (...args: Loose[]) => unknown): this;
  emit(name: string, ...args: unknown[]): unknown;
}
declare const VideoListView: new (params: Loose) => Loose;



class PlayListView extends Emitter {
  declare _$view: Loose;
  declare _container: Loose;
  declare _listView: Loose;
  declare _model: Loose;
  declare _playlist: Loose;
  declare classList: Loose;
  declare static __css__: string;
  declare static __tpl__: string;
  // Filled from mapQuery() via Object.assign and from the list view below.
  declare _index: HTMLElement;
  declare _length: HTMLElement;
  declare _playlistFrame: HTMLElement;
  declare _$menu: Loose;
  _sortedLength = -1;
  declare _$fileDrop: Loose;
  declare _$fileSelect: Loose;
  declare addClass: (name: string) => void;
  declare removeClass: (name: string) => void;
  declare scrollTop: (v?: number) => Loose;
  declare scrollToItem: (item: Loose) => void;
  constructor(...args: Loose[]) {
    super(...args);
    this.initialize(...(args as [Loose]));
  }
  initialize(params?: Loose) {
    this._container = params.container;
    this._model = params.model;
    this._playlist = params.playlist;

    cssUtil.addStyle(PlayListView.__css__);
    const $view = this._$view = uq.html(PlayListView.__tpl__);
    this.classList = ClassList($view[0]);
    this._container.append($view[0]);
    const mq = $view.mapQuery({
      _index: '.playlist-index', _length: '.playlist-length',
      _menu: '.playlist-menu', _fileDrop: '.playlist-file-drop',
      _fileSelect: '.import-playlist-file-select',
      _playlistFrame: '.playlist-frame'
    });
    Object.assign(this, mq.e);
    Object.assign(this, mq.$);

    global.debug.playlistView = this._$view;

    const listView = this._listView = new VideoListView({
      container: this._playlistFrame,
      model: this._model,
      className: 'playlist',
      dragdrop: true,
      dropfile: true,
      enablePocketWatch: false
    });
    listView.on('command', this._onCommand.bind(this));
    listView.on('deflistAdd', this._onDeflistAdd.bind(this));
    listView.on('moveItem', (src: Loose, dest: Loose) => { this._markSort(null); this.emit('moveItem', src, dest); });
    listView.on('filedrop', (data: Loose) => this.emit('command', 'importFile', data));

    this._playlist.on('update',
      _.debounce(this._onPlaylistStatusUpdate.bind(this), 100));

    this._$view.on('click', this._onPlaylistCommandClick.bind(this));
    global.emitter.on('hideHover', () => {
      this._$menu.raf.removeClass('show');
      this._$fileDrop.raf.removeClass('show');
    });
    uq('.zenzaVideoPlayerDialog')
      .on('dragover', this._onDragOverFile.bind(this))
      .on('dragenter', this._onDragEnterFile.bind(this))
      .on('dragleave', this._onDragLeaveFile.bind(this))
      .on('drop', this._onDropFile.bind(this));

    this._$fileSelect.on('change', this._onImportFileSelect.bind(this));

    ['addClass',
      'removeClass',
      'scrollTop',
      'scrollToItem',
    ].forEach(func => (this as Loose)[func] = listView[func].bind(listView));
  }
  toggleClass(className?: Loose, v?: Loose) {
    this.classList.toggle(className, v);
  }
  _onCommand(command?: Loose, param?: Loose, itemId?: Loose) {
    switch (command) {
      default:
        this.emit('command', command, param, itemId);
        break;
    }
  }
  _onDeflistAdd(watchId?: Loose, itemId?: Loose) {
    this.emit('deflistAdd', watchId, itemId);
  }
  _onPlaylistCommandClick(e?: Loose) {
    const target = e.target.closest('.playlist-command');
    if (!target) {
      return;
    }
    const {command, param} = target.dataset;
    e.stopPropagation();
    if (!command) {
      return;
    }
    switch (command) {
      case 'importFileMenu':
        this._$menu.raf.removeClass('show');
        this._$fileDrop.addClass('show');
        return;
      case 'toggleMenu':
        e.stopPropagation();
        e.preventDefault();
        // メニューのすき間を押した時は閉じない。ボタンをもう一度押したら閉じる
        if (e.target.closest('.playlist-menu')) { return; }
        this._fitMenu();
        this._$menu.raf.toggleClass('show');
        return;
      case 'shuffle':
      case 'sortBy':
      case 'reverse':
        this.classList.add('shuffle');
        window.setTimeout(() => this.classList.remove('shuffle'), 1000);
        this._markSort(command === 'sortBy' ? param : null);
        this.emit('command', command, param);
        break;
      default:
        this.emit('command', command, param);
    }
    global.emitter.emitAsync('hideHover');
  }
  /** パネルが低い時は、メニューの中をスクロールさせて全部の項目を押せるようにする */
  _fitMenu() {
    const height = this._$view[0].clientHeight;
    if (height) { this._$menu[0].style.setProperty('--menu-max', `${Math.max(120, height - 48)}px`); }
  }
  /** 最後に選んだ並べ替えに印を付ける。並びが変わる操作（シャッフル・移動・追加）で消す */
  _markSort(param?: Loose) {
    this._sortedLength = param ? this._playlist.length : -1;
    for (const li of this._$menu[0].querySelectorAll('[data-command="sortBy"]')) {
      li.classList.toggle('selected', !!param && li.dataset.param === param);
    }
  }
  _onPlaylistStatusUpdate() {
    const playlist = this._playlist;
    if (this._sortedLength >= 0 && playlist.length > this._sortedLength) { this._markSort(null); }
    else if (this._sortedLength >= 0) { this._sortedLength = playlist.length; }
    this.classList.toggle('enable', playlist.isEnable);
    this.classList.toggle('loop', playlist.isLoop);
    this._index.textContent = playlist.getIndex() + 1;
    this._length.textContent = playlist.length;
  }
  _onDragOverFile(e?: Loose) {
    e.preventDefault();
    e.stopPropagation();
    this._$fileDrop.addClass('is-dragover');
  }
  _onDragEnterFile(e?: Loose) {
    e.preventDefault();
    e.stopPropagation();
    this._$fileDrop.addClass('is-dragover');
  }
  _onDragLeaveFile(e?: Loose) {
    e.preventDefault();
    e.stopPropagation();
    this._$fileDrop.removeClass('is-dragover');
  }
  _onDropFile(e?: Loose) {
    e.preventDefault();
    e.stopPropagation();
    this._$fileDrop.removeClass('show is-dragover');

    const file = (e.originalEvent || e).dataTransfer.files[0];
    if (!file || !/\.playlist\.json$/.test(file.name)) {
      return;
    }

    const fileReader = new FileReader();
    fileReader.onload = (ev: Loose) => {
      window.console.log('Playlist import file read');
      this.emit('command', 'importFile', ev.target.result);
    };

    fileReader.readAsText(file);
  }
  _onImportFileSelect(e?: Loose) {
    e.preventDefault();

    const file = (e.originalEvent || e).target.files[0];
    if (!file || !/\.playlist\.json$/.test(file.name)) {
      return;
    }

    const fileReader = new FileReader();
    fileReader.onload = (ev: Loose) => {
      window.console.log('Playlist import file read');
      this.emit('command', 'importFile', ev.target.result);
    };

    fileReader.readAsText(file);
  }

  get hasFocus() {
    return this._listView.hasFocus;
  }
}
PlayListView.__css__ = (`

    .is-playlistEnable .tabSelect.playlist::after {
      content: '▶';
      color: var(--zt-text-0, #fff);
      text-shadow: 0 0 8px orange;
    }
    .zenzaScreenMode_sideView .is-playlistEnable .is-notFullscreen .tabSelect.playlist::after  {
      text-shadow: 0 0 8px var(--zt-info-strong, #336);
    }

    .playlist-container {
      height: 100%;
      overflow: hidden;
      user-select: none;
    }

    .playlist-header {
      height: 32px;
      border-bottom: 1px solid var(--zt-border-dark, #000);
      background: var(--zt-surface-2, #333);
      color: var(--zt-text-1, #ccc);
      user-select: none;
    }

    .playlist-menu-button {
      display: inline-block;
      cursor: pointer;
      border: 1px solid var(--zt-border-dark, #333);
      padding: 0px 4px;
      margin: 0 0 0 4px;
      background: var(--zt-surface-3, #666);
      font-size: 16px;
      line-height: 28px;
      white-space: nowrap;
    }
    .playlist-menu-button:hover {
      border: 1px outset;
    }
    .playlist-menu-button:active {
      border: 1px inset;
    }
    .playlist-menu-button .playlist-menu-icon {
      font-size: 24px;
      line-height: 28px;
    }

    .playlist-container.enable .toggleEnable,
    .playlist-container.loop   .toggleLoop {
      text-shadow: 0 0 6px var(--zt-danger, #f99);
      color: var(--zt-accent, #ff9);
    }
    .playlist-container .toggleLoop icon {
      font-family: STIXGeneral;
    }

    .playlist-frame {
      height: calc(100% - 32px);
      transition: opacity 0.3s;
    }
    .shuffle .playlist-frame {
      opacity: 0;
    }

    .playlist-count {
      position: absolute;
      top: 0;
      right: 8px;
      display: inline-block;
      font-size: 14px;
      line-height: 32px;
      cursor: pointer;
    }

    .playlist-count .menuTrigger {
      position: relative;
      z-index: 50001;
      display: inline-block;
      height: 28px;
      line-height: 28px;
      padding: 0 8px;
      border-radius: 6px;
    }
    .playlist-count .menuTrigger::before {
      content: '▼';
    }
    .playlist-count .menuTrigger:hover {
      background: var(--zt-overlay-light, rgba(255, 255, 255, 0.12));
    }
    .playlist-count > .playlist-menu {
      --menu-w: 304px;
      --menu-tw: 96px;
      right: 0;
      top: 0;
    }
    .playlist-menu .listInner {
      --menu-cols: 2;
      max-height: var(--menu-max, none);
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .playlist-file-drop {
      display: none;
      position: absolute;
      width: 94%;
      height: 94%;
      top: 3%;
      left: 3%;
      background: var(--zt-surface-0, #000);
      color: var(--zt-text-1, #ccc);
      opacity: 0.8;
      border: 2px solid var(--zt-border-light, #ccc);
      box-shadow: 0 0 4px var(--zt-glow-light, #fff);
      padding: 16px;
      z-index: 100;
    }

    .playlist-file-drop.show {
      opacity: 0.98 !important;
    }

    .playlist-file-drop.drag-over {
      box-shadow: 0 0 8px var(--zt-accent, #fe9);
      background: var(--zt-success-strong, #030);
    }

    .playlist-file-drop * {
      pointer-events: none;
    }

    .playlist-file-drop-inner {
      padding: 8px;
      height: 100%;
      border: 1px dotted var(--zt-border, #888);
    }

    .import-playlist-file-select {
      position: absolute;
      left: 0;
      top: 0;
      text-indent: -9999px;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: pointer;
    }

  `).trim();
PlayListView.__tpl__ = (`
    <div class="playlist-container">
      <div class="playlist-header">
        <label class="playlist-menu-button toggleEnable playlist-command"
          data-command="toggleEnable"><icon class="playlist-menu-icon">▶</icon> 連続再生</label>
        <label class="playlist-menu-button toggleLoop playlist-command"
          data-command="toggleLoop"><icon class="playlist-menu-icon">&#8635;</icon> リピート</label>

        <div class="playlist-count playlist-command" data-command="toggleMenu">
          <span class="menuTrigger"><span class="playlist-index">---</span> / <span class="playlist-length">---</span></span>
          <div class="zenzaPopupMenu playlist-menu">
            <p class="caption">並べ替え</p>
            <div class="listInner">
            <ul>
              <li class="playlist-command is-wide" data-icon="shuffle" data-command="shuffle">シャッフル</li>
              <li class="playlist-command" data-icon="reverse" data-command="reverse">逆順にする</li>
              <li class="playlist-command" data-icon="date" data-command="sortBy" data-param="postedAt">投稿が古い順</li>
              <li class="playlist-command" data-icon="play" data-command="sortBy" data-param="view:desc">再生が多い順</li>
              <li class="playlist-command" data-icon="heart" data-command="sortBy" data-param="like:desc">いいねが多い順</li>
              <li class="playlist-command" data-icon="comment" data-command="sortBy" data-param="comment:desc">コメントが多い順</li>
              <li class="playlist-command" data-icon="title" data-command="sortBy" data-param="title">タイトル順</li>
              <li class="playlist-command" data-icon="long" data-command="sortBy" data-param="duration:desc">動画が長い順</li>
              <li class="playlist-command" data-icon="short" data-command="sortBy" data-param="duration">動画が短い順</li>
            </ul>
            <p class="menuHead">ファイル</p>
            <ul>
              <li class="playlist-command" data-icon="save" data-command="exportFile">保存</li>
              <li class="playlist-command" data-icon="load" data-command="importFileMenu">
                <input type="file" class="import-playlist-file-select" accept=".json" title="ファイルから読み込む">
                読み込む
              </li>
            </ul>
            <p class="menuHead">整理</p>
            <ul>
              <li class="playlist-command" data-icon="check" data-command="removePlayedItem">視聴済みを消す</li>
              <li class="playlist-command" data-icon="unseen" data-command="removeUnplayedItem">未視聴を消す</li>
              <li class="playlist-command is-wide is-danger" data-icon="trash" data-command="removeNonActiveItem">リストの消去</li>
            </ul>
            </div>
          </div>
        </div>
      </div>
      <div class="playlist-frame"></div>
      <div class="playlist-file-drop">
        <div class="playlist-file-drop-inner">
          ファイルをここにドロップ
        </div>
      </div>
    </div>
  `).trim();

export {PlayListView};
