
import { DialogElement } from './DialogElement.js';
import { domEvent } from '../../../lib/src/dom/domEvent';
// import {textUtil} from '../../../lib/src/text/textUtil';
// import {cssUtil} from '../../../lib/src/css/css';
const dll = {};
// GENERATED FROM tools/typescript-stage1/nico-src/SettingPanelElement.ts (Task965). Edit the .ts and run npm run nico:sync.
//===BEGIN===
const { SettingPanelElement } = (() => {
    class SettingPanelElement extends DialogElement {
        static get defaultState() {
            return {
                isOpen: false,
                revision: 0
            };
        }
        static getPlayerSettingMenu(html, conf) {
            return html `
        <details class="player-setting">
        <summary>プレイヤーの設定</summary>
        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="autoPlay"
              .checked=${conf.autoPlay}>
              自動で再生する
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="enableResume"
              .checked=${conf.enableResume}>
              続きから再生する
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
            data-setting-name="enableTogglePlayOnClick"
              .checked=${conf.enableTogglePlayOnClick}>
              画面クリックで再生/一時停止
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="autoFullScreen"
              .checked=${conf.autoFullScreen}>
              自動でフルスクリーンにする
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="enableSingleton"
              .checked=${conf.enableSingleton}>
              ZenzaWatchを起動してるタブがあればそちらで開く<br>
              <small>(singletonモード)</small>
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="enableHeatMap"
              .checked=${conf.enableHeatMap}>
              コメントの盛り上がりをシークバーに表示
          </label>
        </div>
        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="overrideWatchLink"
              .checked=${conf.overrideWatchLink}>
              [Zen]ボタンなしでZenzaWatchを開く(リロード後に反映)
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="enableStoryboard"
              .checked=${conf.enableStoryboard}>
              シークバーにサムネイルを表示
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="audio.autoAdjust"
              .checked=${conf.audio.autoAdjust}
              data-command="toggle-audio.autoAdjust">
              音量を自動でそろえる (小さい動画は上げ、大きい動画は下げる)
          </label>
        </div>

        <div class="control">
          <label>
            <select data-setting-name="audio.autoAdjustMode">
              <option value="both" .selected=${conf['audio.autoAdjustMode'] !== 'down' && conf['audio.autoAdjustMode'] !== 'up'}>上げ下げする</option>
              <option value="down" .selected=${conf['audio.autoAdjustMode'] === 'down'}>下げるだけ</option>
              <option value="up"   .selected=${conf['audio.autoAdjustMode'] === 'up'}>上げるだけ</option>
            </select>
            そろえ方
          </label>
          <label>
            目標
            <input type="number" .value=${conf['audio.targetLoudness']}
              min="-24" max="-5" step="1"
              data-setting-name="audio.targetLoudness" data-type="number">
            LUFS
          </label>
        </div>

        <div class="control">
          <label>
            音量を手で上げる
            <input type="range" .value=${conf['audio.manualBoost']}
              min="1" max="3" step="0.05"
              data-setting-name="audio.manualBoost" data-type="number">
            <small>（1〜3倍。すべての動画に効く）</small>
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="uaa.enable"
              .checked=${conf['uaa.enable']}>
              ニコニ広告の情報を取得する(対応ブラウザのみ)
          </label>
        </div>

        <fieldset class="control setting-children" ?disabled=${!conf['uaa.enable']} aria-label="広告情報を利用する設定">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="supporterCredit.enable"
              .checked=${conf['supporterCredit.enable']}>
              動画の最後に「提供」画面（ニコニ広告・ギフトの支援者）を表示する
          </label>
          <fieldset class="setting-children" ?disabled=${!conf['supporterCredit.enable']} aria-label="提供画面の設定">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="supporterCredit.voice"
              .checked=${conf['supporterCredit.voice']}>
              提供画面の音声（提供読み上げ）を鳴らす
          </label>
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="supporterCredit.gift"
              .checked=${conf['supporterCredit.gift']}>
              提供画面でギフトが落ちてくる演出を表示する
          </label>
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="supporterCredit.skipInPlaylist"
              .checked=${conf['supporterCredit.skipInPlaylist']}>
              連続再生中は提供画面を表示しない
          </label>
          </fieldset>
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="nicoadEnd.enable"
              .checked=${conf['nicoadEnd.enable']}>
              動画が最後で止まったとき、ニコニ広告された動画を表示する
          </label>
        </fieldset>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="enableAutoMylistComment"
              .checked=${conf.enableAutoMylistComment}>
              マイリストコメントに投稿者名を入れる
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="autoDisableNew"
              .checked=${conf.autoDisableNew}>
              旧システムのほうが画質が良さそうな時は旧システムを使う<br>
              <small>たまに誤爆することがあります (回転情報の含まれる動画など)</small>
          </label>
        </div>

        <!-- Task1142: ＠ジャンプの設定は上級者設定の「プレイリスト」へ移した -->
        <div class="control">
          <label>
            <input type="checkbox" class="checkbox" data-setting-name="touch.enable"
            data-command="toggle-touchEnable"
            .checked=${conf.touch.enable}>
              タッチパネルのジェスチャを有効にする
              <small>(2本指左右シーク・上下で速度変更/3本指で動画切替)</small>
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="bestZenTube"
              .checked=${conf.bestZenTube}
              disabled>
              ZenTubeの画質指定は非対応です（YouTube側で選択してください）
          </label>
        </div>

        <div class="control">
          <label>
            <input type="checkbox" class="checkbox"
              data-setting-name="loadLinkedChannelVideo"
              .checked=${conf.loadLinkedChannelVideo}>
              無料期間の切れた動画はdアニメの映像を流す<br>
              <small>(当然ながらdアニメニコニコチャンネル加入が必要)</small>
          </label>
        </div>

        <div class="control">
          <label>
            <select class="menuScale" data-setting-name="menuScale" data-type="number">
              <option value="0.8" .selected=${conf.menuScale == 0.8}>0.8倍</option>
              <option value="1"   .selected=${conf.menuScale == 1}>標準</option>
              <option value="1.2" .selected=${conf.menuScale == 1.2}>1.2倍</option>
              <option value="1.5" .selected=${conf.menuScale == 1.5}>1.5倍</option>
              <option value="2.0" .selected=${conf.menuScale == 2}>2倍</option>
            </select>
            ボタンの大きさ(倍率)
            <small>※ 一部レイアウトが崩れます</small>
          </label>
        </div>
      </details>
      `;
        }
        static getCommentSettingMenu(html, conf) {
            return html `
        <details class="comment-setting">
        <summary>コメント・フォントの設定</summary>
          <div class="control">
            <label>
              <input type="checkbox" class="checkbox"
                data-setting-name="autoCommentSpeedRate"
                .checked=${conf.autoCommentSpeedRate}>
                倍速再生でもコメントは速くしない
                <small>※ コメントのレイアウトが一部崩れます</small>
            </label>
          </div>
          <div class="control">
            <label>
              <input type="checkbox" class="checkbox"
                data-setting-name="backComment"
                .checked=${conf.backComment}>
                コメントを画面全体に流す
                <small>※ 全画面・ワイド表示時、映像を縮小せず画面の端までコメントを重ねます</small>
            </label>
          </div>
          <div class="control">
            <label>
              <input type="checkbox" class="checkbox"
                data-setting-name="baseFontBolder"
                .checked=${conf.baseFontBolder}>
                フォントを太くする
            </label>
          </div>

        <div class="control">
          <label>
            <select class="commentSpeedRate"
              data-setting-name="commentSpeedRate" data-type="number">
                <option value="0.5" .selected=${conf.commentSpeedRate == 0.5}>0.5倍</option>
                <option value="0.8" .selected=${conf.commentSpeedRate == 0.8}>0.8倍</option>
                <option value="1"   .selected=${conf.commentSpeedRate == 1}>標準</option>
                <option value="1.2" .selected=${conf.commentSpeedRate == 1.2}>1.2倍</option>
                <option value="1.5" .selected=${conf.commentSpeedRate == 1.5}>1.5倍</option>
                <option value="2.0" .selected=${conf.commentSpeedRate == 2.0}>2倍</option>
            </select>
            コメントの速度(倍率)
              <small>※ コメントのレイアウトが一部崩れます</small>
          </label>
        </div>

        <div class="control">
          <label>
            <select class="nicoruStyle" data-setting-name="commentPanel.nicoruStyle">
                <option value="dark"   .selected=${conf['commentPanel.nicoruStyle'] !== 'light' && conf['commentPanel.nicoruStyle'] !== 'legacy'}>公式ダークモード風</option>
                <option value="light"  .selected=${conf['commentPanel.nicoruStyle'] === 'light'}>公式ライトモード風</option>
                <option value="legacy" .selected=${conf['commentPanel.nicoruStyle'] === 'legacy'}>旧式</option>
            </select>
            コメント一覧のニコるボタンの見た目
              <small>（もう一度押すとニコるを取り消し）</small>
          </label>
        </div>

        <div class="control">
          <h3>フォント名</h3>
          <label>
          <span class="info">入力例: 「'游ゴシック', 'メイリオ', '戦国TURB'」</span>
            <input type="text" class="textInput" .value=${conf.baseFontFamily}
              aria-label="フォント名" data-setting-name="baseFontFamily">
          </label>
        </div>
        <div class="control">
          <h3>投稿者コメントの影の色</h3>
          <label>
          <span class="info">※ リロード後に反映</span>
          <input type="text" class="textInput"
            pattern="(#[0-9A-Fa-f]{3}|#[0-9A-Fa-f]{6}|^[a-zA-Z]+$)"
            aria-label="投稿者コメントの影の色" data-setting-name="commentLayer.ownerCommentShadowColor"
            .value=${conf.commentLayer.ownerCommentShadowColor}
            >
          </label>
        </div>

        <div class="control">
          <label>
            フォントサイズ(倍率)
            <input type="number" .value=${conf.baseChatScale}
              min="0.5" max="2.0" step="0.1"
              data-setting-name="baseChatScale" data-type="number"
            >
          </label>
        </div>

        <div class="control">
          <label>
            コメントの透明度
            <input type="range" .value=${conf.commentLayerOpacity}
              min="0.1" max="1.0" step="0.1"
              data-setting-name="commentLayerOpacity" data-type="number"
            >
          </label>
          <label>
            かんたんコメント
            <input type="range" .value=${conf.commentLayer.easyCommentOpacity}
              min="0.1" max="1.0" step="0.1"
              data-setting-name="commentLayer.easyCommentOpacity" data-type="number"
            >
          </label>
          <label>
            AIキャラクターコメント
            <input type="range" .value=${conf.commentLayer.aiCommentOpacity}
              min="0.1" max="1.0" step="0.1"
              data-setting-name="commentLayer.aiCommentOpacity" data-type="number"
            >
          </label>
        </div>

        <div class="control">
          <h3>コメントの影</h3>
          <label>
            <input type="radio"
              name="textShadowType"
              data-setting-name="commentLayer.textShadowType"
              .checked=${conf.commentLayer.textShadowType == ''}
              value="">
              標準 (軽い)
          </label>

          <label>
            <input type="radio"
              name="textShadowType"
              data-setting-name="commentLayer.textShadowType"
              .checked=${conf.commentLayer.textShadowType == 'shadow-type2'}
              value="shadow-type2">
              縁取り
          </label>

          <label>
            <input type="radio"
              name="textShadowType"
              data-setting-name="commentLayer.textShadowType"
              .checked=${conf.commentLayer.textShadowType == 'shadow-type3'}
              value="shadow-type3">
            ぼかし (重い)
          </label>

          <label>
            <input type="radio"
              name="textShadowType"
              data-setting-name="commentLayer.textShadowType"
              .checked=${conf.commentLayer.textShadowType == 'shadow-stroke'}
              value="shadow-stroke">
              縁取り2 (対応ブラウザのみ。やや重い)
          </label>

          <label style="font-family: 'dokaben_ver2_1' !important;">
            <input type="radio"
              name="textShadowType"
              data-setting-name="commentLayer.textShadowType"
              .checked=${conf.commentLayer.textShadowType == 'shadow-dokaben'}
              value="shadow-dokaben">
              ドカベン <s>(飽きたら消します)</s>
          </label>
        </div>
      </details>
      `;
        }
        static getFilterSettingMenu(html, conf) {
            const word = Array.isArray(conf.wordFilter) ? conf.wordFilter.join('\n') : conf.wordFilter;
            const command = Array.isArray(conf.commandFilter) ? conf.commandFilter.join('\n') : conf.commandFilter;
            const userId = Array.isArray(conf.userIdFilter) ? conf.userIdFilter.join('\n') : conf.userIdFilter;
            return html `
        <style>
          .filterEdit {
            display: block;
            width: 100%;
            min-height: 100px;
            margin: 0 auto 0;
            color: currentcolor;
          }
        </style>
        <details class="filter-setting">
          <summary>NG・フィルタ設定</summary>
          <div class="control">
            <label>
              <input type="checkbox" class="checkbox"
                data-setting-name="enableFilter"
                .checked=${conf.enableFilter}>
                NGを有効にする
            </label>
          </div>

          <div class="control">
            <label>
              <input type="checkbox" class="checkbox"
                data-setting-name="removeNgMatchedUser"
                .checked=${conf.removeNgMatchedUser}>
                コメントがNGにマッチしたら、その発言者のコメントを全て消す
            </label>
          </div>

          <div class="control" style="text-align: center;">
            <h3>NG共有</h3>
            <label class="short">
              <input type="radio"
                name="sharedNgLevel"
                data-setting-name="sharedNgLevel"
                .checked=${conf.sharedNgLevel == 'NONE'}
                value="NONE">
                OFF
            </label>
            <label class="short">
              <input type="radio"
                name="sharedNgLevel"
                data-setting-name="sharedNgLevel"
                .checked=${conf.sharedNgLevel == 'LOW'}
                value="LOW">
                弱
            </label>
            <label class="short">
              <input type="radio"
                name="sharedNgLevel"
                data-setting-name="sharedNgLevel"
                .checked=${conf.sharedNgLevel == 'MID'}
                value="MID">
                中
            </label>
            <label class="short">
              <input type="radio"
                name="sharedNgLevel"
                data-setting-name="sharedNgLevel"
                .checked=${conf.sharedNgLevel == 'HIGH'}
                value="HIGH">
                強
            </label>
            <label class="short">
              <input type="radio"
                name="sharedNgLevel"
                data-setting-name="sharedNgLevel"
                .checked=${conf.sharedNgLevel == 'MAX'}
                value="MAX">
                MAX
            </label>
          </div>



          <div class="control" style="text-align: center;">
            <h3>表示するコメント（投稿区分）</h3>
            <p class="setting-note">投稿区分と下の配信スレッドの両方がONのコメントを表示します。</p>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.fork0"
                .checked=${conf.filter.fork0}
                value="">
                通常コメント
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.fork1"
                .checked=${conf.filter.fork1}
                value="">
                投稿者コメント
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.fork2"
                .checked=${conf.filter.fork2}
                value="">
                かんたんコメント
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.fork3"
                .checked=${conf.filter.fork3}
                value="">
                AIキャラクターコメント
            </label>
            <h4>配信スレッドの種類</h4>
            <p class="setting-note">同じ名前でも投稿区分とは別の条件です。通常は両方をONにしてください。</p>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.defaultThread"
                .checked=${conf.filter.defaultThread}
                value="">
                通常コメント
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.ownerThread"
                .checked=${conf.filter.ownerThread}
                value="">
                投稿者コメント
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.communityThread"
                .checked=${conf.filter.communityThread}
                value="">
                チャンネルコメント / コミュニティコメント
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.nicosThread"
                .checked=${conf.filter.nicosThread}
                value="">
                ニコスクリプトコメント
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.easyThread"
                .checked=${conf.filter.easyThread}
                value="">
                かんたんコメント
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.aiThread"
                .checked=${conf.filter.aiThread}
                value="">
                AIキャラクターコメント
            </label>
            <!--
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.extraDefaultThread"
                .checked=${conf.filter.extraDefaultThread}
                value="">
                ***extra-default
            </label>
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.extraOwnerThread"
                .checked=${conf.filter.extraOwnerThread}
                value="">
                ***extra-owner
            </label>
            -->
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.extraCommunityThread"
                .checked=${conf.filter.extraCommunityThread}
                value="">
                引用コメント
            </label>
            <!--
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.extraNicosThread"
                .checked=${conf.filter.extraNicosThread}
                value="">
                ***extra-nicos
            </label>
            -->
            <label class="short">
              <input type="checkbox"
                data-setting-name="filter.extraEasyThread"
                .checked=${conf.filter.extraEasyThread}
                value="">
                引用かんたんコメント
            </label>
          </div>
          <div class="control">
            <h3>NGワード</h3>
            <label>
              <textarea
                class="filterEdit"
                aria-label="NGワード" data-setting-name="wordFilter" data-type="array"
                .value=${word}></textarea>
            </label>
            <h3>NGコマンド</h3>
            <label>
              <textarea
                class="filterEdit"
                aria-label="NGコマンド" data-setting-name="commandFilter" data-type="array"
                .value=${command}></textarea>
            </label>
            <h3>NGユーザー</h3>
            <label>
              <textarea
                class="filterEdit"
                aria-label="NGユーザー" data-setting-name="userIdFilter" data-type="array"
                .value=${userId}></textarea>
            </label>
          </div>

        </details>
      `;
        }
        static getContentsTemplate(html, state = {}, props = {}, events = {}) {
            const conf = props.config.props;
            return html `
        <style>
          .dialog.is-open .dialog-background {animation:none;}
          /* Task1174: 設定画面は右寄りに出す（動画の左側が見えたまま変えられる）。
             Task1183: 真ん中の位置を62%にするだけでは幅が広く（画面の6割）、ほとんど真ん中に見えた。
             今は画面の右端に寄せ（右に少し余白）、幅も最大 900px にする。 */
          .dialog {--dialog-width:min(56vw, 900px);left:auto;right:max(16px, 2vw);transform-origin:right center;
            transform:translate(0, calc(-50% + 10px)) scale(0.97);}
          .dialog.is-open {transform:translate(0, -50%);}
          .dialog-background {border:1px solid #455066;color:#e9edf5;box-shadow:0 8px 30px #0008;}
          .dialog-inner {background:#171e2af7;color:#e9edf5;border:1px solid #455066;padding:14px;}
          summary {background:#253346;color:#edf4ff;text-shadow:none;font-size:15px;padding:10px 12px;margin:0 0 6px;border-radius:6px;}
          details {margin:0 0 8px;}
          h3,h4 {background:#253346;color:#edf4ff;text-shadow:none;font-size:13px;padding:7px 9px;}
          button:focus-visible,summary:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible {outline:2px solid #84dccd;outline-offset:3px;}
          .settings-navigation {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:14px;}
          .settings-navigation .setting-note {flex-basis:100%;margin:0;}
          .settings-navigation button {background:#303c51;color:#edf4ff;border:1px solid #53627b;border-radius:6px;padding:7px 10px;font:inherit;}
          /* Task1172: 安全モードのボタン（説明はブラウザの白い説明 title） */
          .settings-navigation .safe-mode-button {border-color:#8a7a3c;cursor:help;}
          label {
            display: block;
            margin: 5px;
            padding: 5px;
            cursor: pointer;
          }
          label.short {
            display: inline-block;
            min-width: 15%;
          }
          label:hover {
            border-radius: 4px;
            background: var(--zt-overlay-dark, rgba(80, 80, 80, 0.3));
          }
          input[type=checkbox], input[type=radio] {
            accent-color:var(--zt-info, #84dccd);
            margin-right: 8px;
          }
          input[type=text], input[type=number], select {
            border-radius: 4px;
            border: 1px solid currentcolor;
            font-size: 13px;
            padding: 6px;
            background: var(--zt-info-strong, #202c3d);
            color: currentcolor;
          }
          input[type=range] {
            width: 70%;
            margin: auto;
            cursor: pointer;
            border-radius: 4px;
            border: 1px solid currentcolor;
          }

          .setting-children {min-width:0;border:0;border-left:2px solid #53627b;margin:4px 0 10px 12px;padding:0 0 0 12px;}
          .setting-children:disabled {color:#939baa;}
          .setting-children input:disabled {opacity:.45;cursor:not-allowed;}
          .setting-note {
            margin: 4px 8px;
            font-size: 12px;
            color:#bdcadb;line-height:1.6;
          }
          .import-export {
            padding: 8px;
            text-align: center;
            outline: none;
          }

          .export-config-button {
            display: inline-block;
          }

          .import-config-file-select {display:block;max-width:100%;margin-top:6px;font:inherit;color:inherit;}
          .import-config-file-select::file-selector-button {background:#303c51;color:#edf4ff;border:1px solid #53627b;border-radius:4px;padding:7px;cursor:pointer;}
          .import-config-file-select-label {display:block;text-align:left;}
          .export-config-button {
            display: inline-block;
            width: 160px;
            padding: 8px;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
            color: var(--zt-text-0, #edf4ff);
            background: var(--zt-info-strong, #303c51);
            border: 0;
          }

        </style>
        <div class="settings-navigation">
          <strong>設定</strong>
          <button type="button" class="command" data-command="openAdvancedSettings">上級者設定を開く</button>
          <!-- Task1172: 不具合が設定によるものかを確かめる安全モード（上級者設定の下にもある）。マウスを乗せると説明が出る -->
          <span class="safe-mode-wrap">
            <button type="button" class="command safe-mode-button" data-command="toggleSafeMode"
              title="【安全モードとは】&#10;保存してある設定を一時的に使わず、すべて初期設定（入れたばかりの状態）で ZenzaWatch を動かします。&#10;&#10;■ こんな時に使ってください&#10;「シークバーが効かない」「コメントが出ない」「ボタンが反応しない」など、おかしな動きが起きた時に、それが自分の設定によるものか、ZenzaWatch 自体の不具合かを確かめられます。&#10;・安全モードで直る → 設定のどれかが原因です。上級者設定で最近変えた項目を戻してみてください。&#10;・安全モードでも起きる → ZenzaWatch 自体の不具合の可能性が高いです。報告してもらえると助かります（通知の履歴の「修復レポート」に、安全モードで試したことが書かれます）。&#10;&#10;■ 安心して試せます&#10;・保存した設定は消えません。&#10;・このタブの間だけ有効です。タブを閉じるか「安全モードを解除」で元に戻ります。&#10;・安全モード中に変えた設定は保存されません。&#10;・押すとページを読み込み直します（再生中の動画は止まります）。">${SettingPanelElement.safeModeActive() ? '安全モードを解除' : '安全モード（不具合の切り分け）'}</button>
            
          </span>
          <button type="button" class="command" data-command="toggleHLSDebug">HLS設定を開く</button>
          <p class="setting-note">コメント増量・ここまで見た・しおり・ABリピート・通知履歴などの詳細設定も上級者設定にあります。</p>
        </div>
        <div data-revision="${state.revision}">
          ${this.getPlayerSettingMenu(html, conf)}
          ${this.getCommentSettingMenu(html, conf)}
          ${this.getFilterSettingMenu(html, conf)}

        <details>
          <summary>設定のインポート・エクスポート</summary>
          <div class="import-export">
            <button type="button" class="export-config-button" data-command="export-config">ファイルに保存</button>
            <label class="import-config-file-select-label">ファイルから読み込む
            <input type="file"
              @change=${events.onImportFileSelect}
              class="import-config-file-select"
              accept=".json,.txt,application/json" aria-label="設定ファイルを読み込む"
              data-command="nop">
            </label>
          </div>
        </details>
        </div>
      `;
        }
        constructor() {
            super();
            Object.assign(this.events, {
                onChange: this.onChange.bind(this),
                onImportFileSelect: this.onImportFileSelect.bind(this)
            });
            this._boundEnableFilterConfig = null;
            this._onEnableFilterConfigUpdate = (key) => {
                if (!this.isOpen) {
                    return;
                }
                const root = this._root;
                if (!root || !Array.from(root.querySelectorAll('[data-setting-name]')).some((node) => node.dataset.settingName === key)) {
                    return;
                }
                this.state.revision++;
                this.requestRender();
            };
        }
        _bindEnableFilterConfig(config) {
            if (this._boundEnableFilterConfig === config) {
                return;
            }
            this._boundEnableFilterConfig?.off?.('update', this._onEnableFilterConfigUpdate);
            this._boundEnableFilterConfig = config || null;
            this._boundEnableFilterConfig?.on?.('update', this._onEnableFilterConfigUpdate);
        }
        async connectedCallback() {
            await super.connectedCallback();
            const dialog = this._dialog;
            dialog?.setAttribute('role', 'dialog');
            dialog?.setAttribute('aria-label', '設定');
            this._bindEnableFilterConfig(this.config);
        }
        async disconnectedCallback() {
            this._bindEnableFilterConfig(null);
            await super.disconnectedCallback();
        }
        get config() {
            return this.props.config;
        }
        set config(v) {
            this.props.config = v;
            this.state.revision++;
            if (this._isConnected) {
                this._bindEnableFilterConfig(v);
                this.requestRender();
            }
        }
        /** Task1172: 安全モード中か（sessionStorage の ZenzaWatchSafeMode。Task1130 と同じ） */
        static safeModeActive() {
            try {
                return window.sessionStorage.getItem('ZenzaWatchSafeMode') === '1';
            }
            catch (_) {
                return false;
            }
        }
        _toggleSafeMode() {
            const active = SettingPanelElement.safeModeActive();
            if (!active && !window.confirm('安全モードで開き直します。\n\nこのタブの間だけ、保存した設定を使わずにすべて初期設定で動きます。' +
                '不具合が安全モードで直るなら、設定のどれかが原因です。\n\n保存した設定は消えません。安全モード中に変えた設定は保存されません。')) {
                return;
            }
            try {
                if (active) {
                    window.sessionStorage.removeItem('ZenzaWatchSafeMode');
                }
                else {
                    window.sessionStorage.setItem('ZenzaWatchSafeMode', '1');
                }
            }
            catch (_) {
                return;
            }
            window.location.reload();
        }
        onCommand(e) {
            if (e.detail?.command === 'toggleSafeMode') {
                e.stopPropagation?.();
                this._toggleSafeMode();
                return;
            }
            if (['toggle-screenFilterPanel', 'openAdvancedSettings', 'toggleHLSDebug'].includes(e.detail?.command)) {
                this.close();
                return; // The original command continues to its existing player/root owner.
            }
            super.onCommand(e);
        }
        onUIEvent(e) {
            // console.nicoru('target', e.target.closest('label, input, select, textarea'), e.target);
            if (e.target.closest('label, input, select, textarea') || e.target.tagName === 'SUMMARY') {
                e.stopPropagation();
                return;
            }
            super.onUIEvent(e);
        }
        onChange(e) {
            const elm = ((e.path && e.path[0]) ? e.path[0] : e.target) || {};
            const { settingName, type } = elm.dataset || {};
            if (!settingName) {
                return super.onChange(e);
            }
            let value = elm.value;
            // console.nicoru('onChange',
            //   {settingName, checked: elm.checked, value, type, tagName: elm.tagName}, elm, e);
            if (elm.tagName === 'INPUT' && elm.type === 'checkbox') {
                value = elm.checked;
            }
            else {
                if (type === 'number') {
                    elm.setCustomValidity?.('');
                    const parsed = Number(value);
                    if (value.trim() === '' || !Number.isFinite(parsed) ||
                        (elm.min !== '' && elm.min !== undefined && parsed < Number(elm.min)) ||
                        (elm.max !== '' && elm.max !== undefined && parsed > Number(elm.max)) ||
                        (elm.validity && !elm.validity.valid)) {
                        elm.setCustomValidity?.('指定された範囲の数値を入力してください。');
                        elm.reportValidity?.();
                        e.stopPropagation();
                        return;
                    }
                    value = parsed;
                }
                else if (['boolean', 'json'].includes(type)) {
                    try {
                        value = JSON.parse(value);
                    }
                    catch {
                        elm.setCustomValidity?.('入力内容を確認してください。');
                        elm.reportValidity?.();
                        e.stopPropagation();
                        return;
                    }
                }
                else if (type === 'array') {
                    value = value.split('\n');
                }
            }
            // console.nicoru({settingName, value, type});
            this.config.props[settingName] = value;
            e.stopPropagation();
        }
        onOpen() {
            super.onOpen();
            this.state.revision++;
        }
        async onImportFileSelect(e) {
            e.preventDefault();
            e.stopPropagation();
            const file = e.target.files[0];
            if (!file) {
                return;
            }
            // Task1167: 上級者設定の「設定JSON」をメモ帳で保存したファイル（.txt）も読めるようにする
            if (!/\.(json|txt)$/i.test(file.name)) {
                alert('設定ファイル（.json）を選択してください。');
                e.target.value = '';
                return;
            }
            if (!confirm(`ファイル "${file.name}" で書き換えますか？`)) {
                return;
            }
            domEvent.dispatchCommand(e.target, 'close');
            const fileReader = new FileReader();
            fileReader.onload = ev => {
                try {
                    // Task1167: 上級者設定と同じ取り込み。正しくない項目があっても全体を止めず、その項目だけ今の値のまま残す
                    const result = this.config.importJson(ev.target.result, { lenient: true }) || { skipped: [] };
                    if (result.skipped && result.skipped.length) {
                        alert(`設定を読み込みました。次の${result.skipped.length}項目は値が正しくないので、今の値のままにしました：\n${result.skipped.slice(0, 20).join('\n')}${result.skipped.length > 20 ? '\n…' : ''}`);
                    }
                    location.reload();
                }
                catch (error) {
                    alert(`設定を読み込めませんでした: ${error.message}`);
                }
            };
            fileReader.onerror = () => alert('設定ファイルを読み取れませんでした。');
            fileReader.readAsText(file);
        }
    }
    if (window.customElements) {
        customElements.get('zenza-setting-panel') || customElements.define('zenza-setting-panel', SettingPanelElement);
    }
    return { SettingPanelElement };
})();
//===END===
export {
  SettingPanelElement
};
