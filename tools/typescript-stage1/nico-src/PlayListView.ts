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
    listView.on('moveItem', (src: Loose, dest: Loose) => this.emit('moveItem', src, dest));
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
        this._$menu.raf.addClass('show');
        return;
      case 'shuffle':
      case 'sortBy':
      case 'reverse':
        this.classList.add('shuffle');
        window.setTimeout(() => this.classList.remove('shuffle'), 1000);
        this.emit('command', command, param);
        break;
      default:
        this.emit('command', command, param);
    }
    global.emitter.emitAsync('hideHover');
  }
  _onPlaylistStatusUpdate() {
    const playlist = this._playlist;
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

    .playlist-container .shuffle {
      font-size: 14px;
    }
    .playlist-container .shuffle::after {
      content: '(´・ω・｀)';
    }
    .playlist-container .shuffle:hover::after {
      content: '(｀・ω・´)';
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

    .playlist-count:before {
      content: '▼';
    }
    .playlist-count:hover {
      text-decoration: underline;
    }
    .playlist-menu {
      position: absolute;
      right: 0px;
      top: 24px;
      min-width: 150px;
      background: var(--zt-surface-2, #333) !important;
    }

    .playlist-menu li {
      line-height: 20px;
      border: none !important;
    }

    .playlist-menu .separator {
      border: 1px inset;
      border-radius: 3px;
      margin: 8px 8px;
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
      text-indent: -9999px;
      width: 100%;
      height: 20px;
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
          <span class="playlist-index">---</span> / <span class="playlist-length">---</span>
          <div class="zenzaPopupMenu playlist-menu">
            <div class="listInner">
            <ul>
              <li class="playlist-command" data-command="shuffle">
                シャッフル
              </li>
              <li class="playlist-command" data-command="reverse">
                逆順にする
              </li>
              <li class="playlist-command" data-command="sortBy" data-param="postedAt">
                古い順に並べる
              </li>
              <li class="playlist-command" data-command="sortBy" data-param="view:desc">
                再生の多い順に並べる
              </li>
              <li class="playlist-command" data-command="sortBy" data-param="comment:desc">
                コメントの多い順に並べる
              </li>
              <li class="playlist-command" data-command="sortBy" data-param="like:desc">
                いいねの多い順に並べる
              </li>
              <li class="playlist-command" data-command="sortBy" data-param="title">
                タイトル順に並べる
              </li>
              <li class="playlist-command" data-command="sortBy" data-param="duration:desc">
                動画の長い順に並べる
              </li>
              <li class="playlist-command" data-command="sortBy" data-param="duration">
                動画の短い順に並べる
              </li>

              <hr class="separator">
              <li class="playlist-command" data-command="exportFile">ファイルに保存 &#x1F4BE;</li>

              <li class="playlist-command" data-command="importFileMenu">
                <input type="file" class="import-playlist-file-select" accept=".json">
                ファイルから読み込む
              </li>

              <hr class="separator">
              <li class="playlist-command" data-command="removePlayedItem">視聴済み動画を消す ●</li>
              <li class="playlist-command" data-command="removeUnplayedItem">未視聴の動画を消す</li>
              <li class="playlist-command" data-command="removeNonActiveItem">リストの消去 ×</li>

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
