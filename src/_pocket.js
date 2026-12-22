// ==UserScript==
// @name        MylistPocket
// @namespace   https://github.com/segabito/
// @description 動画をあとで見る ＋ 簡易NG機能。 ZenzaWatchとの連携も可能。
// @match       *://www.nicovideo.jp/*
// @match       *://ext.nicovideo.jp/robots.txt*
// @match       *://ch.nicovideo.jp/*
// @match       *://com.nicovideo.jp/*
// @match       *://commons.nicovideo.jp/*
// @match       *://dic.nicovideo.jp/*
// @match       *://ex.nicovideo.jp/*
// @match       *://info.nicovideo.jp/*
// @match       *://search.nicovideo.jp/*
// @match       *://uad.nicovideo.jp/*
// @match       *://site.nicovideo.jp/*
// @match       *://anime.nicovideo.jp/*
// @match       https://www.google.com/search?*
// @match       https://www.google.co.jp/search?*
// @match       https://*.bing.com/*
// @exclude     *://ads*.nicovideo.jp/*
// @exclude     *://www.upload.nicovideo.jp/*
// @exclude     *://www.nicovideo.jp/watch/*?edit=*
// @exclude     *://ch.nicovideo.jp/tool/*
// @exclude     *://flapi.nicovideo.jp/*
// @exclude     *://dic.nicovideo.jp/p/*
// @exclude     *://ext.nicovideo.jp/thumb/*
// @exclude     *://ext.nicovideo.jp/thumb_channel/*
// @version     0.5.112-task1186
// @grant       none
// @author      segabito macmoto
// @license     public domain
// ==/UserScript==

import {ZenzaLodash} from '../packages/lib/src/infra/lodashLite';
import {gate} from '../packages/lib/src/message/gate';
import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';
import {netUtil} from '../packages/lib/src/infra/netUtil';
import {textUtil} from '../packages/lib/src/text/textUtil';
import {workerUtil} from '../packages/lib/src/infra/workerUtil';
import {IndexedDbStorage} from '../packages/lib/src/infra/IndexedDbStorage';
import {css} from '../packages/lib/src/css/css';
import {Emitter, PromiseHandler} from '../packages/lib/src/Emitter';
import {AntiPrototypeJs} from '../packages/lib/src/infra/AntiPrototype-js';
import {CrossDomainGate} from '../packages/lib/src/infra/CrossDomainGate';
import {StorageWriter} from '../packages/lib/src/infra/StorageWriter';
import {DataStorage} from '../packages/lib/src/infra/DataStorage';
import {reg} from '../packages/lib/src/text/reg';
import {parseThumbInfo} from '../packages/lib/src/nico/parseThumbInfo';
import {OwnerSupplement} from '../packages/lib/src/nico/OwnerSupplement';
import {ThumbInfoCacheDb} from '../packages/lib/src/nico/ThumbInfoCacheDb';
import {ThumbnailSourcePolicy} from '../packages/lib/src/nico/ThumbnailSourcePolicy';
import {PocketHoverSurface} from '../packages/zenza/src/pocket/PocketHoverSurface';
import {PocketThumbnail} from '../packages/zenza/src/pocket/PocketThumbnail';
import {PocketDescriptionCard} from '../packages/zenza/src/pocket/PocketDescriptionCard';
import {PocketCardMetadataLoader} from '../packages/zenza/src/pocket/PocketCardMetadataLoader';
import {AdDecorationLoader} from '../packages/lib/src/nico/AdDecorationLoader';
import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';
import {objUtil} from '../packages/lib/src/infra/objUtil';
import {bounce} from '../packages/lib/src/infra/bounce';
// GENERATED FROM tools/typescript-stage1/nico-src/PocketEntry.ts (Task1178). Edit the .ts and run npm run nico:sync.
//@require AntiPrototypeJs
AntiPrototypeJs().then(() => {
    const PRODUCT = 'MylistPocket';
    const monkey = (PRODUCT) => {
        // The monkey function is stringified and injected into the page world.
        // Its dependencies must live inside this function, not the outer userscript.
        // Task1182: 外部の lodash をやめ、使う関数だけを同梱する（ページの window._ には触らない）。
        //@require ZenzaLodash
        const _ = ZenzaLodash;
        //@require ThumbnailSourcePolicy
        //@require PocketHoverSurface
        //@require PocketThumbnail
        //@require PocketDescriptionCard
        //@require PocketCardMetadataLoader
        const console = window.console;
        const { workerUtil } = window.MylistPocketLib;
        //const $ = window.jQuery;
        console.log(`%c${PRODUCT}`, 'font-family: "Apple LiGothic"; padding: 4px; background: red; color: white; font-size: 150%;');
        const TOKEN = 'r:' + (Math.random());
        const CONSTANT = {
            BASE_Z_INDEX: 100000
        };
        const MylistPocket = { debug: {} };
        window.MylistPocket = MylistPocket;
        const protocol = location.protocol;
        const global = {
            debug: MylistPocket.debug,
            TOKEN,
            PRODUCT
        };
        const __css__ = (`
      ${PocketDescriptionCard.CSS}
      a[href*='watch/'] > g-img {
        position: inherit;
      }

      .mylistPocketHoverMenu {
        display: none;
        opacity: 0.8;
        position: absolute;
        z-index: ${CONSTANT.BASE_Z_INDEX + 100000};
        font-size: 8pt;
        padding: 0;
        line-height: 26px;
        font-weight: bold;
        text-align: center;
        transition: box-shadow 0.2s ease, opacity 0.4s ease, padding 0.2s ease;
        user-select: none;
      }

      .mylistPocketHoverMenu.is-busy {
        opacity: 0 !important;
        pointer-events: none;
      }
        .mylistPocketHoverMenu.is-otherDomain .wwwOnly {
          display: none;
        }
        .mylistPocketHoverMenu.is-otherDomain:not(.is-zenzaReady) .wwwZenzaOnly {
          display: none;
        }
        .mylistPocketHoverMenu .zenzaMenu {
          display: none;
        }
        .mylistPocketHoverMenu.is-zenzaReady .zenzaMenu {
          display: inline-block;
        }


      .mylistPocketButton {
        /*font-family: Menlo;*/
        display: block;
        font-weight: bolder;
        cursor: pointer;
        width: 32px;
        height: 26px;
        background: #ccc;
        color: black;
        cursor: pointer;
        box-shadow: 1px 1px 1px #000;
        transition:
          0.1s box-shadow ease,
          0.1s transform ease;
        font-size: 16px;
        line-height: 24px;
        -webkit-user-select: none;
        user-select: none;
        outline: none;
      }

      .mylistPocketButton:hover {
        transform: scale(1.2);
        box-shadow: 4px 4px 5px #000;
      }

      .mylistPocketButton:active {
        transform: scale(1.0);
        box-shadow: none;
        transition: none;
      }

      .is-deflistUpdating .mylistPocketButton.deflist-add::after,
      .is-deflistSuccess  .mylistPocketButton.deflist-add::after,
      .is-deflistFail     .mylistPocketButton.deflist-add::after,
      .mylistPocketButton:hover::after, #mylistPocket-poupup [tooltip] {
        content: attr(tooltip);
        position: absolute;
        /*top:  0px;
        left: 50%;*/
        top:  50%;
        right: -8px;
        padding: 2px 4px;
        white-space: nowrap;
        font-size: 12px;
        color: #fff;
        background: #333;
        transform: translate3d(-50%, -120%, 0);
        transform: translate3d(100%, -50%, 0);
        pointer-events: none;
      }

      .is-deflistUpdating .mylistPocketButton.deflist-add {
        cursor: wait;
        opacity: 0.9;
        transform: scale(1.0);
        box-shadow: none;
        transition: none;
        background: #888;
        border-style: inset;
      }
      .is-deflistSuccess .mylistPocketButton.deflist-add,
      .is-deflistFail    .mylistPocketButton.deflist-add {
        transform: scale(1.0);
        box-shadow: none;
        transition: none;
      }
      .is-deflistSuccess  .mylistPocketButton.deflist-add::after {
        content: attr(data-result);
        background: #393;
      }
      .is-deflistFail     .mylistPocketButton.deflist-add::after {
        content: attr(data-result);
        background: #933;
      }
      .is-deflistUpdating .mylistPocketButton.deflist-add::after {
        content: '更新中';
        background: #333;
      }

      .mylistPocketButton + .mylistPocketButton {
        margin-top: 4px;
      }

      .mylistPocketHoverMenu:hover {
        font-weight: bolder;
        opacity: 1;
      }

      .mylistPocketHoverMenu:active {
      }

      .mylistPocketHoverMenu.is-show {
        display: block;
      }

      #mylistPocket-popup {
        display: none;
        perspective: 800px;
      }
      #mylistPocket-popup.is-firefox {
        /*perspective: none !important;*/
        position: fixed;
        transform: translate3d(-50%, -50%, 0);
        opacity: 0;
        transition: 0.3s opacity ease;
        top: -9999px; left: -9999px;
      }

      #mylistPocket-popup.show {
        display: block;
      }
      #mylistPocket-popup.is-firefox.show {
        top: 50%;
        left: 50%;
        opacity: 1;
      }


      #mylistPocket-popup .owner-icon {
        width: 64px;
        height: 64px;
        transform-origin: center;
        transform-origin: center;
        transition:
          0.2s transform ease,
          0.2s box-shadow ease
        ;
      }
      #mylistPocket-popup .owner-icon:hover {
      }

      #mylistPocket-popup .description a:not(.mpp-card-title):not(.mpp-card-thumb):not(.mpp-card-owner) {
        color: #ffff00 !important;
        text-decoration: none !important;
        font-weight: normal !important;
        display: inline-block;
      }
      #mylistPocket-popup .description a.watch {
        position: relative;
        display: block;
        backface-visibility: hidden;
      }

      #mylistPocket-popup .description a[data-title]:hover::after {
        content: attr(data-title);
        position: absolute;
        top: -16px;
        left: 0;
        word-break: break-all;
        line-height: 12px;
        padding: 4px;
        font-size: 12px;
        color: #333;
        background: #ffc;
        opacity: 0.8;
        user-select: none;
        pointer-events: none;
      }

      #mylistPocket-popup .description a:not(.mpp-card-title):not(.mpp-card-thumb):not(.mpp-card-owner):visited {
        color: #ffff99 !important;
      }
      #mylistPocket-popup .description button:not(.mpp-card-info) {
        /*font-family: Menlo;*/
        font-size: 16px;
        font-weight: bolder;
        margin: 4px 8px;
        padding: 4px 8px;
        cursor: pointer;
        border-radius: 0;
        background: #333;
        color: #ccc;
        border: solid 2px #ccc;
        outline: none;
      }
      #mylistPocket-popup .description button:not(.mpp-card-info):hover {
        transform: translate(-2px,-2px);
        box-shadow: 2px 2px 2px #000;
        background: #666;
        transition:
          0.2s transform ease,
          0.2s box-shadow ease
          ;
      }
      #mylistPocket-popup .description button:not(.mpp-card-info):active {
        transform: none;
        box-shadow: none;
        transition: none;
      }
      #mylistPocket-popup .description button:not(.mpp-card-info):active::hover {
        opacity: 0;
      }

      #mylistPocket-popup .watch {
        display: block;
        position: relative;
        line-height: 60px;
        box-sizing: border-box;
        padding: 4px 16px;;
        min-height: 60px;
        width: 280px;
        margin: 8px 10px;
        background: #444;
        border-radius: 4px;
      }

      #mylistPocket-popup .watch:hover {
        background: #446;
      }

      #mylistPocket-popup .videoThumbnail {
        position: absolute;
        right: 16px;
        height: 60px;
        transform-origin: center;
        transition:
          0.2s transform ease,
          0.2s box-shadow ease
        ;
      }
      #mylistPocket-popup .videoThumbnail:hover {
        transform: scale(2);
        box-shadow: 0 0 8px #888;
        transition:
          0.2s transform ease 0.5s,
          0.2s box-shadow ease 0.5s
        ;
      }


    .zenzaPlayerContainer.is-error   #mylistPocket-popup,
    .zenzaPlayerContainer.is-loading #mylistPocket-popup,
    .zenzaPlayerContainer.error   #mylistPocket-popup,
    .zenzaPlayerContainer.loading #mylistPocket-popup {
      opacity: 0;
      pointer-events: none;
    }

    .mylistPocketHoverMenu.is-guest .is-need-login {
      display: none !important;
    }

      .xDomainLoaderFrame {
        position: fixed;
        left: -100%;
        top: -100%;
        width: 64px;
        height: 64px;
        opacity: 0;
        border: 0;
      }

      body.BaseLayout {
        margin-top: 0 !important;
      }
      ${location.host === 'www.niovideo.jp' ? `
      #siteHeader {
        position: sticky;
        left: 0 !important;
        will-change: transform;
      }

      body.nofix #siteHeader {
        position: static;
      }

      .RankingMainContainer-header {
        position: sticky;
        top: 36px;
        z-index: 1000;
        background:
          linear-gradient(to bottom,
            rgba(255, 255, 255, 0),
            rgba(255, 255, 255, 0.7),
            rgba(255, 255, 255, 1.0),
            rgba(255, 255, 255, 0.8),
            rgba(232, 232, 255, 0)
          );
      }
      .nofix .RankingMainContainer-header {
        top: 0;
      }

      .RankingBaseItem {
        border-radius: 0 !important;
        box-shadow: none !important;
        border: 1px solid silver;
        pointer-events: none;
        user-select: none;
        display: grid;
      }
        .RankingBaseItem .Card-link {
          display: grid;
          grid-template-rows: 108px auto;
        }
          .RankingBaseItem .Card-media {
            position: static;
            pointer-events: auto;
          }
            .VideoThumbnail {
              border-radius: 0 !important;
            }
          .RankingBaseItem .Card-title {
            pointer-events: auto;
            user-select: auto;
            height: auto;
            max-height: 49px;
            -webkit-line-clamp: unset;

          }
          .RankingBaseItem .Card-secondary {
            width: 100%;
            user-select: none;
            pointer-events: none;
            align-self: end;
            overflow: hidden;

          }

      [data-nicoad-grade=gold] .Thumbnail.VideoThumbnail {
        background: #f7e01c;
      }
      [data-nicoad-grade=silver] .Thumbnail.VideoThumbnail {
        background: #dfeaec;
      }

      .MatrixRanking-body.GlobalHeader#siteHeader #siteHeaderInner {
        width: 1232px;
      }

      .MatrixRanking-body .RankingRowRank {
        line-height: 48px;
        height: 48px;
        pointer-events: none;
        user-select: none;
      }
      .MatrixRanking-body .RankingMatrixVideosRow {
        width: ${1232 + 64}px;
        margin-left: ${-64}px;
      }
      .MatrixRanking-body .RankingRowRank {
        position: sticky;
        left: -8px;
        z-index: 100;
        transform: none;
        padding-right: 16px;
        width: 64px;
        overflow: visible;
        text-align: right;
        mix-blend-mode: difference;
        text-shadow:
           1px  1px 0 #fff,
           1px -1px 0 #fff,
          -1px  1px 0 #fff,
          -1px -1px 0 #fff;

              }
      ` : ''}
    `).trim();
        const nicoadHideCss = `
      .nicoadVideoItemWrapper {
        display: none;
      }
      [aria-label="nicovideo-content"] > div > div > div:nth-of-type(2) > div:nth-of-type(2) > div {
        > a:is([data-anchor-page="tag"], [data-anchor-page="search"]):has(div:is(.c_serviceColor\\.nicoadGold, .c_serviceColor\\.nicoadGray)) {
          display: none;
        }
      }
      [aria-label="nicovideo-content"] > div > section > div:nth-of-type(2) {
        > div > div:first-of-type > div:nth-of-type(2) > div:has(a[data-anchor-page="ranking_genre"]),
        > div > div:has(a[data-anchor-page="ranking_custom"]) {
          &:has(div:is(.c_serviceColor\\.nicoadGold, .c_serviceColor\\.nicoadGray)) {
            display: none;
          }
        }
      }
    `.trim();
        const responsiveCss = `
      [aria-label="nicovideo-content"]:has([data-anchor-page="ranking_custom"]) > section > div {
        min-width: unset;
      }
    `.trim();
        const hideTagCss = (tagName) => `
      [aria-label="nicovideo-content"] > div > section > div:nth-of-type(2) > div > div:last-of-type > div:first-of-type:has(a[data-anchor-page="ranking_genre"]):has(a[data-anchor-href^="/ranking/genre/"][data-anchor-href$="?tag=${encodeURIComponent(tagName.trim())}"]) > div:nth-of-type(2) {
        display: none;
      }
    `.trim();
        const __tpl__ = (`
      <div class="mylistPocketHoverMenu scalingUI zen-family">
        <button class="mylistPocketButton command deflist-add wwwZenzaOnly is-need-login" data-command="deflist"
          tooltip="あとで見る">&#x271A;</button>
        <button class="mylistPocketButton command info" data-command="info"
          tooltip="動画情報を表示">？</button>
        <button class="mylistPocketButton command playlist-queue zenzaMenu" data-command="playlist-queue"
          tooltip="ZenzaWatchのプレイリストに追加">▶</button>
      </div>
      </div>

      <div id="mylistPocket-popup" class="zen-family">
        <span slot="video-title">【実況】どんぐりころころの大冒険 Part1(最終回)</span>
        <a href="/watch/sm9" slot="watch-link"></a>
        <img slot="video-thumbnail" data-type="image">
        <a slot="owner-page-link" href="https://www.nicovideo.jp/user/1234" class="owner-page-link target-change" data-type="link" rel="noopener"><img slot="owner-icon" class="owner-icon" src="https://secure-dcdn.cdn.nimg.jp/nicoaccount/usericon/defaults/blank_s.jpg" data-type="image"></img></a>

        <span slot="upload-date"     data-type="date">1970/01/01 00:00</span>
        <span slot="view-counter"    data-type="int">12,345</span>
        <span slot="mylist-counter"  data-type="int">6,789</span>
        <span slot="comment-counter" data-type="int">2,525</span>

        <span slot="duration" class="duration">1:23</span>

        <span slot="owner-id">1234</span>
        <span slot="locale-owner-name">ほげほげ</span>

        <div slot="error-description"></div>
        <div class="description" slot="description" data-type="html"></div>
        <span slot="last-res-body"></span>

      </div>

      <template id="mylistPocket-popup-template">
        <style>

          :host(#mylistPocket-popup) {
            position: fixed;
            z-index: 10000000;
            transform: translate3d(-50%, -50%, 0);
            opacity: 0;
            transition: 0.3s opacity ease;
            top: -9999px; left: -9999px;
          }

          :host(#mylistPocket-popup.show) {
            top: 50%;
            left: 50%;
            opacity: 1;
            pointer-events: auto;
          }

          .root.is-otherDomain .wwwOnly {
            display: none;
          }
          .root.is-otherDomain:not(.is-zenzaReady) .wwwZenzaOnly {
            display: none;
          }

          * {
            box-sizing: border-box;
            font-kerning: none;
          }

          a {
            color: #ffff00;
            font-weight: bold;
            display: inline-block;
          }

          a:visited {
            color: #ffff99;
          }

          button {
            font-size: 14px;
            padding: 8px 8px;
            cursor: pointer;
            border-radius: 0;
            margin: 0;
            background: #333;
            color: #ccc;
            border: solid 2px #ccc;
            outline: none;
            line-height: 20px;
            user-select: none;
            -webkit-user-select: none;
            -moz-user-select: none;
          }
          button:hover {
            transform: translate(-4px,-4px);
            box-shadow: 4px 4px 4px #000;
            background: #666;
            transition:
              0.2s transform ease,
              0.2s box-shadow ease
              ;
          }

          button.is-updating {
            cursor: wait;
          }
          button.is-active,
          button:active {
            transform: none;
            box-shadow: none;
            transition: none;
          }
          button.is-active::after,
          button:active::after {
            opacity: 0;
          }


          [tooltip] {
            position: relative;
          }

          .is-deflistUpdating .deflist-add::after,
          .is-deflistSuccess  .deflist-add::after,
          .is-deflistFail     .deflist-add::after,
          [tooltip]:hover::after {
            content: attr(tooltip);
            position: absolute;
            top:  0px;
            left: 50%;
            padding: 2px 4px;
            white-space: nowrap;
            font-size: 14px;
            color: #fff;
            background: #333;
            transform: translate3d(-50%, -120%, 0);
            pointer-events: none;

          }


          .root {
            text-align: left;
            outline-offset: 8px;
            border: 12px solid rgba(32, 32, 32, 0);
            border-radius: 20px;
            padding: 8px 0;
            background: rgba(0, 0, 0, 0.7);
            color: #ccc;
            box-shadow: 0 0 16px #000;
            transition:
              0.6s -webkit-clip-path ease,
              0.6s clip-path ease,
              0.5s transform ease;
              /*0.4s border-radius ease-out 0.4s,
              0.4s height ease-out 0.4s*/
            ;
          }

          .root * {
          }

          .root.show {
            opacity: 1;
            pointer-events: auto !important;
          }

          .root.is-loading,
          .root.is-loading.is-ok,
          .root.is-loading.is-fail {
            text-align: center;
            position: relative;
            width: 190px;
            height: 190px;
            padding: 32px;
            opacity: 0.8;
            cursor: wait;
            border-radius: 100%;
            clip-path: circle(100px at center) !important;
            transition: none;
            outline: none;
            transform: none !important;
          }
          .root.is-firefox {
          }
          .root.is-loading > * {
            pointer-events: none;
          }

          .root.is-setting {
            transform: rotateX(180deg);
          }

          .root.is-setting > *:not(.setting-panel) {
            pointer-events: none;
            z-index: 1;
          }

          .root:not(.is-setting) > .setting-panel {
            pointer-events: none;
          }

          .root.is-setting > .setting-panel {
            display: block;
            opacity: 1;
            pointer-events: auto;
          }

          .root.is-loading         .loading-inner,
          .root.is-loading.is-ok   .loading-inner,
          .root.is-loading.is-fail .loading-inner {
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate3d(-50%, -50%, 0);
          }

          .loading-inner .spinner {
            font-size: 64px;
            display: inline-block;
            animation-name: spin;
            animation-iteration-count: infinite;
            animation-duration: 3s;
            animation-timing-function: linear;
          }

          @keyframes spin {
            0%   { transform: rotate(0deg); }
            100% { transform: rotate(1800deg); }
          }



          .root.is-ok {
            width: 800px;
            /*clip-path: circle(800px at center);*/
          }

          .root.is-ok.noclip {
            clip-path: none;
          }

          .root.is-fail {
            font-size: 120%;
            white-space: nowrap;
            text-align: center;
            padding: 16px;
          }

          .root.is-loading>*:not(.loading-now),
          .root.is-loading.is-ok>*:not(.loading-now),
          .root.is-loading.is-fail>*:not(.loading-now),
          .root.is-fail:not(.is-loading)>*:not(.error-info),
          .root.is-ok:not(.is-loading)>*:not(.video-detail):not(.setting-panel) {
            display: none !important;
          }

          .root.is-loading>.loading-now,
          .root.is-fail>.error-info,
          .root.is-ok>.video-detail {
            display: block;
          }

          .header {
            padding: 8px 8px 8px;
            font-size: 12px;
          }
            .upload-date {
              margin-right: 8px;
            }
            .counter span + span {
              margin-left: 8px;
            }
            .video-title {
              font-weight: bolder;
              font-size: 22px;
              margin-bottom: 4px;
            }

            .close-button {
              position: absolute;
              right: 0;
              top: 0;
              transition: 0.2s background ease, 0.2s border-color ease;
              cursor: pointer;
              width: 48px;
              height: 48px;
              font-size: 28px;
              line-height: 36px;
              text-align: center;
              user-select: none;
              border: 6px solid rgba(80, 80, 80, 0.5);
              border-color: transparent;
              border-radius: 0 16px 0 0;
            }
            .close-button:hover {
              background: #333;
              /*border-color: rgba(0, 0, 0, 0.9);*/
              /*transform: translate(-50%, -50%) scale(2.5);*/
            }
            .close-button:active {
              /*transform: translate(-50%, -50%) scale(2) rotate(360deg);*/
              box-shadow: none;
              transition: none;
            }

            .is-setting .close-button {
              display: none;
            }




          .main {
            display: flex;
            background: rgba(0, 0, 0, 0.2);
            box-shadow: 0 0 4px rgba(0, 0, 0, 0.5) inset;
          }

          .main-left {
            width: 360px;
            padding: 8px;
            z-index: 100;
          }
            .video-thumbnail-container {
              position: relative;
              width: 360px;
              height: 270px;
              background: #000;
              /*box-shadow: 2px 2px 4px #000;*/
            }
            .video-thumbnail-container ::slotted(img) {
              width: 360px !important;
              height: 270px !important;
              object-fit: contain;
            }

            .video-thumbnail-container .duration {
              position: absolute;
              display: inline-block;
              right: 0;
              bottom: 0;
              font-size: 14px;
              background: #000;
              color: #fff;
              padding: 2px 4px;
            }
            .video-thumbnail-container:hover .duration {
              display: none;
            }


          .main-right {
            position: relative;
            padding: 0;
            flex-grow: 1;
            font-size: 14px;
          }

            ::slotted(.owner-page-link) {
              display: inline-block;
              vertical-align: middle;
            }

            .owner-page-link img {
              border: 1px solid #333;
              border-radius: 3px;
            }

            .video-info {
              /*background: rgba(0, 0, 0, 0.2);*/
              max-height: 282px;
              overflow-x: hidden;
              overflow-y: scroll;
              overscroll-behavior: contain;
            }

            *::-webkit-scrollbar,
            .video-info::-webkit-scrollbar {
              background: rgba(34, 34, 34, 0.5);
            }

            *::-webkit-scrollbar-thumb,
            .video-info::-webkit-scrollbar-thumb {
              border-radius: 0;
              background: #666;
            }

            *::-webkit-scrollbar-button,
            .video-info::-webkit-scrollbar-button {
              background: #666;
              display: none;
            }

            *::scrollbar,
            .video-info::scrollbar {
              background: #222;
            }

            *::scrollbar-thumb,
            .video-info::scrollbar-thumb {
              border-radius: 0;
              background: #666;
            }

            *::scrollbar-button,
            .video-info::scrollbar-button {
              background: #666;
              display: none;
            }

            .scrollable {
              overscroll-behavior: contain;
            }

            .owner-info {
              margin: 16px;
              display: table;
            }

              .owner-info * {
                vertical-align: middle;
                word-break: break-all;
              }

              .owner-info>* {
                display: table-cell !important;
              }

              .owner-name {
                display: inline-block;
                padding: 8px;
                font-size: 18px;
              }
              .owner-info.is-favorited {
                font-weight: bolder;
                color: orange;
              }

              .owner-info.is-ng {
                color: #888;
                text-decoration: line-through;
              }

              .is-channel .owner-name::before {
                content: 'CH';
                margin: 0 4px;
                background: #999;
                color: #333;
                padding: 2px 4px;
                border: 1px solid;
              }

              .locale-owner-name::after {
                content: ' さん';
              }

              .owner-info .add-ng-button,
              .owner-info .add-fav-button {
                visibility: hidden;
                pointer-events: none;
              }
              .is-ng-enable .owner-info:hover .add-ng-button,
              .is-ng-enable .owner-info:hover .add-fav-button {
                visibility: visible;
                pointer-events: auto;
              }

            .description {
              word-break: break-all;
              line-height: 1.5;
              padding: 0 16px 8px;
            }

            .description:first-letter {
              font-size: 24px;
            }

            .last-res-body {
              margin: 16px 16px 0;
              border: 1px solid #ccc;
              padding: 4px;
              border-radius: 4px;
              word-break: break-all;
              font-size: 12px;
              min-height: 24px;
            }


          .footer {
            padding: 8px;
            backface-visibility: hidden;
          }

            .pocket-button {
              cusror: pointer;
            }

            .pocket-button:active {
            }


            .video-tags {
              display: block;
            }

              .tag-container {
                display: inline-block;
                position: relative;
                padding: 4px 8px;
                border: 1px solid #888;
                border-radius: 4px;
                margin: 0 20px 4px 0;
              }
              .tag-container .tag {
                display: inline-block;
                font-size: 14px;
                color: #ccc;
                text-decoration: none;
                cursor: pointer;
              }
              .tag-container .tag.channel-search {
                margin-left: 8px;
                color: #ccc !important;
                padding: 0 8px;
              }
              .tag-container:hover .tag {
                color: #fff !important;
              }
              .tag-container.is-favorited .tag {
                font-weight: bolder;
                color: orange !important;
              }
              .tag-container.is-ng .tag {
                text-decoration: line-through;
                color: #888 !important;
              }
              .zenzaPlayerContainer .tagItemMenu {
                margin: 0 8px;
              }


              .tag-container       .add-ng-button,
              .tag-container       .add-fav-button {
                position: absolute !important;
                visibility: hidden;
                pointer-events: none;
              }
              .is-ng-enable .tag-container:hover .add-ng-button,
              .is-ng-enable .tag-container:hover .add-fav-button {
                visibility: visible;
                pointer-events: auto;
                width: 24px;
                height: 24px;
                line-height: 24px;
                font-size: 24px;
                vertical-align: bottom;
                display: inline-block;
              }
              .is-ng-enable .tag-container:hover .add-ng-button {
                right: -16px;
              }
              .is-ng-enable .tag-container:hover .add-fav-button {
                left: -16px;
              }

            .footer-menu {
              position: absolute;
              right: 0px;
              bottom: 0px;
              transform: translate3d(0, 120%, 0);
              opacity: 1;
              transition:
                0.4s opacity ease 0.4s,
                0.4s transform ease 0.4s;
            }

            .is-setting .video-detail .footer-menu {
              transform: translate3d(0, 0, 0);
              opacity: 0;
            }

              .footer-menu button {
                min-width: 70px;
              }

              .regular-menu {
                display: inline-block;
                background: rgba(0, 0, 0, 0.7);
                position: relative;
                border-radius: 8px;
                padding: 12px 16px;
                box-shadow: 0 0 16px #000;
              }

              .is-deflistUpdating .deflist-add {
                cursor: wait;
                opacity: 0.9;
                transform: scale(1.0);
                box-shadow: none;
                transition: none;
              }
              .is-deflistSuccess .deflist-add,
              .is-deflistFail    .deflist-add {
                transform: scale(1.0);
                box-shadow: none;
                transition: none;
              }
              .is-deflistSuccess  .deflist-add::after {
                content: attr(data-result);
                background: #393;
              }
              .is-deflistFail     .deflist-add::after {
                content: attr(data-result);
                background: #933;
              }
              .is-deflistUpdating .deflist-add::after {
                content: '更新中';
                background: #333;
              }

              .zenza-menu {
                display: none;
              }

              .is-zenzaReady .zenza-menu {
                display: inline-block;
                background: rgba(0, 0, 0, 0.7);
                margin-left: 32px;
                position: relative;
                border-radius: 8px;
                padding: 12px 16px;
                box-shadow: 0 0 16px #000;
              }

              .is-zenzaReady .zenza-menu::after {
                content: 'ZenzaWatch';
                position: absolute;
                left: 50%;
                bottom: 10px;
                padding: 2px 8px;
                transform: translate(-50%, 100%);
                pointer-events: none;
                font-weith: bolder;
                background: rgba(0, 0, 0, 0.7);
                pointer-events: none;
                border-radius: 4px;
                white-space: nowrap;
              }

              .setting-menu {
                display: inline-block;
                background: rgba(0, 0, 0, 0.7);
                margin-left: 32px;
                position: relative;
                border-radius: 8px;
                padding: 12px 16px;
                box-shadow: 0 0 16px #000;
              }

          .toggle-setting-button {
            font-size: 32px;
            border-radius: 100%;
            border: 12px solid #333;
            cursor: pointer;
            background: rgba(32, 32, 32, 1);
            transition:
              0.2s transform ease
              ;
          }

          .toggle-setting-button:hover {
            transform: scale(1.2);
            box-shadow: none;
            background: rgba(32, 32, 32, 1);
            background: transparent;
          }

          .toggle-setting-button:active {
            transform: scale(1.0);
          }

          .mylist-comment-link {
            cursor: pointer;
          }

          .setting-panel {
            opacity: 0;
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            padding: 8px 12px;
            z-index: 10000;
            background: rgba(50, 50, 64, 0.9);
            border-radius: 16px;
            color: #ccc;
            /*-webkit-user-select: none;
            user-select: none;*/
            transform: rotateX(180deg);
            transition: 0.25s opacity ease 0.25s;
          }
          .is-setting .setting-panel {
            transition: 0.25s opacity ease;
          }
            .setting-panel-main {
              width: 100%;
              height: 100%;
              overflow-y: scroll;
              overflow-x: hidden;
            }

            .root:not(.is-setting) .setting-panel .footer-menu {
              transform: translate3d(0, 0, 0);
              opacity: 0;
            }

            .root.is-setting       .setting-panel .footer-menu {
              right:  -12px;
              bottom: -12px;
              transform: translate3d(0, 120%, 0);
              opacity: 1;
              transition:
                opacity 0.4s ease 0.4s,
                transform 0.4s ease 0.4s;
            }


            .close-setting-menu {
              display: inline-block;
              background: rgba(0, 0, 0, 0.7);
              margin-left: 32px;
              position: relative;
              border-radius: 8px;
              padding: 12px 16px;
              box-shadow: 0 0 16px #000;
            }

            .setting-label {
              display: inline-block;
              line-height: 24px;
              padding: 8px;
            }

            .setting-label:hover {
              text-shadow: 0 0 4px #996;
            }

            .setting-label * {
              cursor: pointer;
            }

            .setting-label input[type=checkbox] {
              transform: scale(2);
              margin: 8px;
              vertical-align: middle;
            }

            .setting-label input + span {
              font-size: 16px;
            }

            .setting-label input:checked + span {
            }


            .setting-fav,
            .setting-ng-textarea,
            .setting-fav-textarea {
              display: none;
            }

            .is-ng-enable .setting-fav {
              display: block;
            }
            .is-ng-enable .setting-ng-textarea,
            .is-ng-enable .setting-fav-textarea {
              display: flex;
            }

              .setting-ng-text-column,
              .setting-fav-text-column {
                flex: 1;
                position: relative;
                padding: 8px;
              }

                .setting-ng-text-column textarea,
                .setting-fav-text-column textarea {
                  width: 100%;
                  height: 150px;
                  background: transparent;
                  color: #ccc;
                }

            .setting-ng-label {
              display: none;
            }

            .is-ng-enable .setting-ng-label {
              display: inline-block;
            }


          .add-ng-button,
          .add-fav-button {
            display: none;
          }

          .is-ng-enable .add-ng-button,
          .is-ng-enable .add-fav-button {
            display: inline-block;
            position: relative;
            width: 32px;
            height: 32px;
            line-height: 32px;
            font-size: 28px;
            padding: 0;
            margin: 0;
            /*border-radius: 100%;*/
            border: none;
            text-align: center;
            color: red;
            font-weight: bolder;
            cursor: pointer;
            background: transparent;
            box-shadow: none;
            transition:
              0.2s transform ease,
              0.2s text-shadow ease;
          }
          .is-ng-enable .add-fav-button {
            color: orange;
          }
          .is-ng-enable .add-ng-button:hover,
          .is-ng-enable .add-fav-button:hover {
            transform: scale(1.2);
            text-shadow: 2px 2px 4px black;
          }
          .is-ng-enable .add-ng-button:active,
          .is-ng-enable .add-fav-button:active {
            transform: scale(1.0);
            text-shadow: 0   0   2px black;
          }
          .is-ng-enable .add-ng-button:hover::after,
          .is-ng-enable .add-fav-button:hover::after {
            content: 'NG登録';
            position: absolute;
            top: 0;
            left: 50%;
            transform: translate(-50%, -80%);
            font-size: 12px;
            line-height: 12px;
            white-space: nowrap;
            background: rgba(192, 192, 192, 0.8);
            color: #000;
            opacity: 0.9;
            padding: 2px 4px;
            text-shadow: none;
            font-weight: normal;
            pointer-events: none !important;
          }
          .is-ng-enable .is-ng .add-ng-button:hover::after,
          .is-ng-enable .is-ng .add-fav-button:hover::after {
            content: 'NG解除';
          }
          .is-ng-enable .add-fav-button:hover::after {
            content: '強調登録';
          }
          .is-ng-enable .is-favorited .add-fav-button:hover::after {
            content: '強調解除';
          }
          .is-ng-enable .add-ng-button:active:hover::after,
          .is-ng-enable .add-fav-button:active:hover::after {
            display: none;
          }

       </style>
        <div class="popup root">
          <div class="loading-now">
            <div class="loading-inner">
              <span class="spinner">&#8987;</span>
            </div>
          </div>
          <div class="error-info">
            <slot name="error-description"></slot>
          </div>
          <div class="video-detail">
            <div class="header">
              <div class="video-title"><slot name="video-title"></slot></div>

              <span class="upload-date">投稿: <slot name="upload-date"/></span>
              <span class="counter">
                <span class="view-counter">再生: <slot name="view-counter"/></span>
                <span class="comment-counter">コメント: <slot name="comment-counter"/></span>
                <span class="mylist-counter command2" data-command="mylist-comment-open">マイリスト:
                  <span class="mylist-comment-link command" data-command="mylist-comment-open">&#x274F;</span>
                  <slot name="mylist-counter"/>
                </span>
              </span>
              <div class="close-button command" data-command="close" tooltip="閉じる">
                &#x2716;
              </div>
            </div>

            <div class="main">

              <div class=" main-left">
                <div class="video-thumbnail-container">
                  <slot name="video-thumbnail"></slot>
                  <span class="duration"><slot name="duration"></slot></slot>
                </div>
              </div>

              <div class="video-info main-right scrollable">

                <div class="owner-info">
                  <slot name="owner-page-link"></slot>
                  <span class="owner-name"><slot name="locale-owner-name"></slot>
                  <button class="add-fav-button command" data-command="toggle-fav-owner">★</button>
                  <button class="add-ng-button command" data-command="toggle-ng-owner">&#x2716;</button>
                  </span>
                </div>

                <div class="description">
                  <slot name="description"></slot>
                </div>

                <div class="last-res-body">
                  <slot name="last-res-body"></slot>
                </div>


              </div>

            </div>

            <div class="footer">
              <div class="video-tags">
                <slot name="tag"></slot>
              </div>
            </div>
            <div class="footer-menu scalingUI">
              <div class="regular-menu">
                <button
                  class="mylistPocketButton deflist-add pocket-button command command-watch-id wwwZenzaOnly"
                  data-command="deflist-add"
                  tooltip="あとで見る"
                >あとで見る</button>
                <button
                  class="pocket-button command command-watch-id"
                  data-command="mylist-window"
                  tooltip="マイリスト"
                >マイ</button>
                <button
                  class="pocket-button command command-watch-id"
                  data-command="open-mylist-open"
                  tooltip="公開マイリスト"
                >公開</button>
                 <button
                  class="pocket-button command command-video-id"
                  data-command="twitter-hash-open"
                  tooltip="Twitterの反応"
                >#Twitter</button>
              </div>


              <div class="zenza-menu">
                <button
                  class="pocket-button command command-watch-id"
                  data-command="zenza-open-now"
                  tooltip="ZenzaWatchで開く"
                >Zen</button>
                <button
                  class="pocket-button command command-watch-id"
                  data-command="playlist-inert"
                  tooltip="プレイリスト(次に再生)"
                >playlist</button>
                <button
                  class="pocket-button command command-watch-id"
                  data-command="playlist-queue"
                  tooltip="プレイリスト(末尾に追加)"
                >▶</button>
              </div>

              <div class="setting-menu">
                <button
                  class="pocket-button command"
                  data-command="toggle-setting"
                >設 定</button>
              </div>

            </div>
          </div>
          <div class="setting-panel">

            <div class="setting-panel-main scrollable">
              <h2>MylistPocket 設定</h2>
              <label class="setting-label">
                <input
                  type="checkbox"
                  class="setting-form"
                  data-config-name="videoInfo.openNewWindow"
                >
                <span>タグやリンクを新しいタブで開く</span>
              </label>

              <label class="setting-label">
                <input
                  type="checkbox"
                  class="setting-form"
                  data-config-name="enableAutoComment"
                  data-config-namespace="mylist"
                >
                <span>マイリストコメントに投稿者名を入れる</span>
              </label>

              <label class="setting-label">
                <input
                  type="checkbox"
                  class="setting-form"
                  data-config-name="responsive.matrix"
                  data-config-namespace=""
                >
                <span>カスタムランキングのサムネイルを画面幅に合わせて小さくする</span>
              </label>

              <h2>NG設定(リロード後に反映)</h2>
              <label class="setting-label">
                <input
                  type="checkbox"
                  class="setting-form"
                  data-config-name="enable"
                  data-config-namespace="ng"
                >
                <span>簡易NG＆強調機能を使う</span>
              </label>

              <label class="setting-label">
                <input
                  type="checkbox"
                  class="setting-form"
                  data-config-name="hide"
                  data-config-namespace="nicoad"
                >
                <span>検索結果やランキングのニコニ広告を消す</span>
              </label>

              <label class="setting-label wwwOnly wwwZenzaOnly setting-ng-label">
                <input
                  type="checkbox"
                  class="setting-form"
                  data-config-name="syncZenza"
                  data-config-namespace="ng"
                >
                <span>NGタグ・投稿者をZenzaWatchにも反映する</span>
              </label>

              <div class="setting-ng-textarea setting-ng">
                <div class="setting-ng-text-column">
                  投稿者ID
                  <textarea
                    class="setting-form"
                    data-config-name="owner"
                    data-config-namespace="ng"
                  ></textarea>
                </div>
                <div class="setting-ng-text-column">
                  タグ
                  <textarea
                    class="setting-form"
                    data-config-name="tag"
                    data-config-namespace="ng"
                  ></textarea>
                </div>
                <div class="setting-ng-text-column">
                  タイトル・説明文
                  <textarea
                    class="setting-form"
                    data-config-name="word"
                    data-config-namespace="ng"
                  ></textarea>
                </div>
               </div>
              <h2 class="setting-fav">強調表示設定</h2>
              <div class="setting-fav-textarea setting-fav">
                <div class="setting-fav-text-column">
                  投稿者ID
                  <textarea
                    class="setting-form"
                    data-config-name="owner"
                    data-config-namespace="fav"
                  ></textarea>
                </div>
                <div class="setting-fav-text-column">
                  タグ
                  <textarea
                    class="setting-form"
                    data-config-name="tag"
                    data-config-namespace="fav"
                  ></textarea>
                </div>
                <div class="setting-fav-text-column">
                  タイトル・説明文
                  <textarea
                    class="setting-form"
                    data-config-name="word"
                    data-config-namespace="fav"
                  ></textarea>
                </div>
               </div>

             </div>

            <div class="footer-menu">
              <div class="close-setting-menu">
                <button
                  class="pocket-button command"
                  data-command="toggle-setting"
                >戻 る</button>
              </div>
            </div>

          </div>
        </div>
      </template>
    `).trim();
        const __ng_css__ = `
      /* [data-decoration-video-id] ランキング・タグ・検索  .item 検索（旧） */

      /*
       * Task1186: NG の動画は、カードの大きさをそのまま残して中身を隠し、上に「Hide by MylistPocket」を重ねる。
       * 以前は表示形式ごとのクラス（cq-t_inline-size や w_thumbnail.l）で目印の大きさを決めていたが、
       * 検索・タグのリスト表示にも cq-t_inline-size が付くようになり、タイル用の大きさ（横幅の % の余白）が
       * 当たって目印が画面いっぱいに広がっていた（大百科2652）。カードの寸法に依存しない形にする。
       */
      body:not(.is-ng-disable) [data-decoration-video-id]:has(.is-ng-rejected) {
        position: relative;
        pointer-events: none;

        > * {
          visibility: hidden;
        }

        &::before {
          position: absolute;
          z-index: 1;
          inset: 0 0 var(--sizes-x6, 24px) 0;
          margin: auto;
          width: var(--sizes-x8, 32px);
          height: var(--sizes-x8, 32px);

          @media (prefers-color-scheme: light) {
            content: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="w_x6 h_x6 fill_icon.baseDisabled"><path fill="hsl(0 0% 70%)" fill-rule="evenodd" d="M20.21 5.81H14.4l2.38-2.24a.83.83 0 0 0 .05-1.17.8.8 0 0 0-1.16-.04L12 5.81 8.33 2.36a.8.8 0 0 0-1.16.04c-.3.34-.28.86.05 1.17L9.6 5.8H3.8C2.8 5.81 2 6.61 2 7.6v10.7c0 1 .8 1.8 1.79 1.8h2.26l1.35 1.56c.23.26.6.26.82 0l1.35-1.57h4.86l1.35 1.57c.23.26.6.26.82 0l1.35-1.57h2.26c1 0 1.79-.8 1.79-1.78V7.6c0-.99-.8-1.79-1.79-1.79" clip-rule="evenodd"></path></svg>');
          }
          @media (prefers-color-scheme: dark) {
            content: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="w_x6 h_x6 fill_icon.baseDisabled"><path fill="hsl(0 0% 40%)" fill-rule="evenodd" d="M20.21 5.81H14.4l2.38-2.24a.83.83 0 0 0 .05-1.17.8.8 0 0 0-1.16-.04L12 5.81 8.33 2.36a.8.8 0 0 0-1.16.04c-.3.34-.28.86.05 1.17L9.6 5.8H3.8C2.8 5.81 2 6.61 2 7.6v10.7c0 1 .8 1.8 1.79 1.8h2.26l1.35 1.56c.23.26.6.26.82 0l1.35-1.57h4.86l1.35 1.57c.23.26.6.26.82 0l1.35-1.57h2.26c1 0 1.79-.8 1.79-1.78V7.6c0-.99-.8-1.79-1.79-1.79" clip-rule="evenodd"></path></svg>');
          }
        }

        &::after {
          content: 'Hide by MylistPocket';
          position: absolute;
          z-index: 0;
          inset: 0;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          padding-bottom: var(--sizes-x2, 8px);
          box-sizing: border-box;
          background-color: var(--colors-layer-surface-low-em);
          border-radius: var(--radii-m);
          font-weight: var(--font-weights-bold);
          font-size: var(--font-sizes-base);
          color: var(--colors-text-on-layer-low-em);
        }
      }

      /* NG を一時的にOFFにした時は、隠さずに薄く表示する（カードの中のリンクは形を変えない） */
      body.is-ng-disable [data-decoration-video-id]:has(.is-ng-rejected) {
        opacity: 0.5;
      }

      [data-decoration-video-id]:has(.is-ng-wait),
      .item.is-ng-wait {
        outline: 1px dotted rgba(192, 192, 192, 0.8);
      }

      [data-decoration-video-id]:has(.is-ng-queue),
      .item.is-ng-queue {
        outline: 2px dotted rgba(192, 192, 192, 0.8);
      }

      [data-decoration-video-id]:has(.is-ng-current),
      .item.is-ng-current {
        outline: 3px dotted rgba(128, 225, 128, 0.8);
      }

      [data-decoration-video-id]:has(.is-ng-resolved),
      .item.is-ng-resolved {
        outline: 0px solid green;
      }

      [data-decoration-video-id]:has(.is-fav-favorited),
      .item.is-fav-favorited {
        outline: 3px dotted orange;
        outline-offset: 3px;
      }
      .item.videoRanking.is-fav-favorited {
        outline-offset: -3px;
      }

      [data-decoration-video-id]:has(.is-ng-rejected),
      .item.is-ng-rejected {
        outline: none;
      }

      .VideoItem.NC-VideoCard.is-ng-rejected,
      .VideoItem.VideoCard.is-ng-rejected {
        opacity: 0;
        pointer-events: none;
        visibility: hidden;
      }

      .VideoItem .VideoItem-postDate {
        line-height: 16px;
        vertical-align: top;
        font-size: 12px;
        color: #666;
      }

      .item.is-ng-rejected,
      .NicorepoTimelineItem.is-ng-rejected {
        display: none;
        opacity: 0;
        pointer-events: none;
      }

      body.is-ng-disable .is-ng-rejected:not([data-decoration-video-id] *) {
        outline: none;
        display: block !important;
        pointer-events: auto;
        opacity: 0.5;
        visibility: visible;
      }

      /* チャンネル検索 */
        #search .item.is-ng-rejected {
          display: none;
        }
    `;
        // TODO: ライブラリ化
        const util = MylistPocket.util = (() => {
            const util = {};
            util.mixin = function (self, o) {
                Object.keys(o).forEach(f => {
                    if (!_.isFunction(o[f])) {
                        return;
                    }
                    if (_.isFunction(self[f])) {
                        return;
                    }
                    self[f] = o[f].bind(o);
                });
            };
            util.attachShadowDom = function ({ host, tpl, mode = 'open' }) {
                const root = host.attachShadow ?
                    host.attachShadow({ mode }) : host.createShadowRoot();
                const node = document.importNode(tpl.content, true);
                root.appendChild(node);
                return root;
            };
            /*
             * Task 092: 動画の参照（sm/nm/so/ss の ID・/watch/・/shorts/・www./sp. の URL・nico.ms）の「解析」を1か所にまとめ、
             * 説明文の「リンク化」（httpLink）と、ページ上のリンクからの解決（resolveNicoVideoLink、HoverMenu 等）で同じものを使う。
             * 以前の httpLink は、sm〜 等を正規表現で <a> にする置換を何回も重ねた後で、既存の <a> を退避していたため、
             * フルURL・/shorts/ss〜・nico.ms・既にリンクの文字列を混ぜると、二重のリンク化や href の中の置換が起きていた
             * （例: https://www.nicovideo.jp/shorts/ss123 の中の ss123 が <a> になり、その href の中の ss123 がさらに <a> になる）。
             * 今は、HTML を一度 DOM（<template> の中なので画像の読み込み等は起きない）にしてから、
             * <a> の外の文字だけを順に見てリンクにする。文字列の置換で HTML を組み立てることはしない。
             * ZenzaWatch 本体の説明文（VideoInfoPanel）の Task 074・088 の処理とは別物（MylistPocket の中だけで使う）。
             */
            const NICO_VIDEO_ID = /^(?:sm|nm|so|ss)[0-9]+$/;
            const NICO_VIDEO_HOSTS = ['www.nicovideo.jp', 'sp.nicovideo.jp'];
            const toVideoReference = (watchId, source) => {
                const type = watchId.startsWith('ss') ? 'shorts' : 'watch';
                return { watchId, type, source, canonicalUrl: `https://www.nicovideo.jp/${type}/${watchId}` };
            };
            /**
             * sm123・/watch/sm123・/shorts/ss123・https://(www|sp).nicovideo.jp/(watch|shorts)/…・https://nico.ms/… を解析する。
             * 動画でなければ null。ss〜 の正規の URL は、今の本家に合わせて /shorts/ss〜。
             * /watch/ の後ろが数字だけ（スレッドID）のものも、以前と同じく動画として扱う。
             * @param {string} value
             * @returns {{watchId: string, type: 'watch'|'shorts', source: string, canonicalUrl: string}|null}
             */
            util.parseNicoVideoReference = function (value) {
                if (typeof value !== 'string') {
                    return null;
                }
                const v = value.trim();
                if (NICO_VIDEO_ID.test(v)) {
                    return toVideoReference(v, 'id');
                }
                let url, source;
                try {
                    if (/^\/(?:watch|shorts)\//.test(v)) {
                        url = new URL(v, 'https://www.nicovideo.jp/');
                        source = 'path';
                    }
                    else if (/^https?:\/\//i.test(v)) {
                        url = new URL(v);
                        source = 'url';
                    }
                    else {
                        return null;
                    }
                }
                catch (e) {
                    return null;
                }
                const host = url.hostname.toLowerCase();
                const path = url.pathname;
                let m;
                if (host === 'nico.ms') {
                    m = /^\/((?:sm|nm|so|ss)[0-9]+)\/?$/.exec(path);
                    return m ? toVideoReference(m[1], 'nico.ms') : null;
                }
                if (!NICO_VIDEO_HOSTS.includes(host)) {
                    return null;
                }
                if ((m = /^\/watch\/((?:sm|nm|so|ss)?[0-9]+)\/?$/.exec(path))) {
                    return toVideoReference(m[1], source);
                }
                if ((m = /^\/shorts\/(ss[0-9]+)\/?$/.exec(path))) {
                    return toVideoReference(m[1], source);
                }
                return null;
            };
            // Google のリダイレクト用のリンク（https://www.google.com/url?…&url=… または ?q=…）。1段だけ解く
            const GOOGLE_HOST = /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/;
            const unwrapGoogleRedirect = (absoluteUrl) => {
                let url;
                try {
                    url = new URL(absoluteUrl);
                }
                catch (e) {
                    return null;
                }
                if (!GOOGLE_HOST.test(url.hostname.toLowerCase()) || url.pathname !== '/url') {
                    return null;
                }
                const target = url.searchParams.get('url') || url.searchParams.get('q');
                return target && /^https?:\/\//i.test(target) ? target : null;
            };
            const toAbsoluteUrl = (href) => {
                try {
                    return new URL(href, document.baseURI || location.href).href;
                }
                catch (e) {
                    return null;
                }
            };
            const parseAbsoluteVideoUrl = (absoluteUrl) => {
                const ref = absoluteUrl ? util.parseNicoVideoReference(absoluteUrl) : null;
                return ref && (ref.source === 'url' || ref.source === 'nico.ms') ? ref : null;
            };
            /**
             * ページ上のリンク（または URL の文字列）の最終的なリンク先が、www./sp.nicovideo.jp・nico.ms の動画なら、その解析結果。
             * data-href → href の順に見る。Google のリダイレクト用リンクは、中の URL が上の3つのホストの時だけ解く
             * （任意のサイトへのリダイレクトは対象にしない）。
             * @param {HTMLAnchorElement|Element|string} link
             */
            util.resolveNicoVideoLink = function (link) {
                if (!link) {
                    return null;
                }
                const candidates = typeof link === 'string' ? [link] :
                    (link.getAttribute ? [link.getAttribute('data-href'), link.getAttribute('href')] : []);
                for (const candidate of candidates) {
                    if (!candidate) {
                        continue;
                    }
                    const absoluteUrl = toAbsoluteUrl(candidate);
                    const ref = parseAbsoluteVideoUrl(absoluteUrl) || parseAbsoluteVideoUrl(unwrapGoogleRedirect(absoluteUrl));
                    if (ref) {
                        return ref;
                    }
                }
                return null;
            };
            // Task 088（ZenzaWatch 本体の説明文）と同じ方針: スクリプトとして動き得るものだけを取り除く
            const UNSAFE_ELEMENTS = 'script,iframe,frame,object,embed,base,meta,link,form,style';
            const UNSAFE_URL = /^[\s\u0000-\u001f]*(javascript|data|vbscript):/i;
            const sanitizeFragment = (root) => {
                for (const e of root.querySelectorAll(UNSAFE_ELEMENTS)) {
                    e.remove();
                }
                for (const e of root.querySelectorAll('*')) {
                    for (const { name, value } of [...e.attributes]) {
                        const n = name.toLowerCase();
                        if (n.startsWith('on') ||
                            (['href', 'src', 'action', 'formaction', 'xlink:href'].includes(n) && UNSAFE_URL.test(value))) {
                            e.removeAttribute(name);
                        }
                    }
                }
            };
            const createLink = (href, text, className, isNewWindow) => {
                const a = document.createElement('a');
                a.setAttribute('href', href);
                a.setAttribute('rel', 'noopener');
                if (isNewWindow) {
                    a.setAttribute('target', '_blank');
                }
                a.setAttribute('class', className);
                a.textContent = text;
                return a;
            };
            const VIDEO_LINK_CLASS = 'videoLink target-change';
            // URL の直後に付きがちな句読点・閉じ括弧（対応する開き括弧が URL の中に無いもの）を外す
            const trimUrl = (url) => {
                const count = (s, c) => s.split(c).length - 1;
                for (;;) {
                    const last = url.slice(-1);
                    if ('.,:;!?\'"'.includes(last) ||
                        (last === ')' && count(url, '(') < count(url, ')')) ||
                        (last === ']' && count(url, '[') < count(url, ']'))) {
                        url = url.slice(0, -1);
                        continue;
                    }
                    return url;
                }
            };
            const linkForUrl = (url) => {
                const ref = util.parseNicoVideoReference(url);
                if (ref) {
                    return createLink(ref.canonicalUrl, url, VIDEO_LINK_CLASS, false);
                }
                let m;
                if ((m = /^https?:\/\/seiga\.nicovideo\.jp\/seiga\/(im[0-9]+)$/i.exec(url))) {
                    return createLink(`https://seiga.nicovideo.jp/seiga/${m[1]}`, url, 'seigaLink', true);
                }
                if ((m = /^https?:\/\/com\.nicovideo\.jp\/community\/(co[0-9]+)$/i.exec(url))) {
                    return createLink(`https://com.nicovideo.jp/community/${m[1]}`, url, 'communityLink', true);
                }
                if (/^https?:\/\/www\.nicovideo\.jp\/(?:mylist|series|user)\/[0-9]/i.test(url)) {
                    return createLink(url, url, VIDEO_LINK_CLASS, false);
                }
                return createLink(url, url, 'otherSite', true);
            };
            const linkForWord = (word) => {
                if (word.startsWith('@')) {
                    return createLink(`https://twitter.com/${word.slice(1)}`, word, 'twitterLink', true);
                }
                if (/^im[0-9]+$/.test(word)) {
                    return createLink(`https://seiga.nicovideo.jp/seiga/${word}`, word, 'seigaLink', true);
                }
                if (/^co[0-9]+$/.test(word)) {
                    return createLink(`https://com.nicovideo.jp/community/${word}`, word, 'communityLink', true);
                }
                const ref = util.parseNicoVideoReference(word);
                if (ref) {
                    return createLink(ref.canonicalUrl, word, VIDEO_LINK_CLASS, false);
                }
                return createLink(`https://www.nicovideo.jp/${word}`, word, VIDEO_LINK_CLASS, false);
            };
            // URL・@ID・watch/数字 等・sm/nm/so/ss/im/co + 数字
            const TOKEN = /(https?:\/\/[\x21-\x3b\x3d\x3f-\x7e]+)|(@[A-Za-z0-9_]+|(?:watch|shorts|mylist|series|user)\/[0-9]+|(?:sm|nm|so|ss|im|co)[0-9]+)/g;
            const WORD_CHAR = /[A-Za-z0-9_]/;
            const linkifyText = (text) => {
                const frag = document.createDocumentFragment();
                let pos = 0, m;
                TOKEN.lastIndex = 0;
                while ((m = TOKEN.exec(text)) !== null) {
                    let token = m[0], node;
                    if (m[1]) {
                        const next = token.slice(1).search(/https?:\/\//i);
                        token = trimUrl(next >= 0 ? token.slice(0, next + 1) : token);
                        node = linkForUrl(token);
                    }
                    else {
                        const before = text.charAt(m.index - 1), after = text.charAt(m.index + token.length);
                        if ((before && WORD_CHAR.test(before)) || (after && WORD_CHAR.test(after))) {
                            TOKEN.lastIndex = m.index + 1;
                            continue;
                        }
                        node = linkForWord(token);
                    }
                    if (m.index > pos) {
                        frag.append(text.slice(pos, m.index));
                    }
                    frag.append(node);
                    pos = m.index + token.length;
                    TOKEN.lastIndex = pos;
                }
                if (pos === 0) {
                    return null;
                }
                if (pos < text.length) {
                    frag.append(text.slice(pos));
                }
                return frag;
            };
            /**
             * 説明文（ニコニコが返す文字列。<a>・<br> を含むこともある）を、リンクを付けた DocumentFragment にする。
             * 既存の <a> の中は触らない（href も変えない。動画へのリンクなら videoLink の印だけ付ける）。
             */
            util.httpLinkFragment = function (html) {
                const tpl = document.createElement('template');
                tpl.innerHTML = html === undefined || html === null ? '' : String(html);
                const root = tpl.content;
                sanitizeFragment(root);
                for (const a of root.querySelectorAll('a')) {
                    if (util.resolveNicoVideoLink(a)) {
                        a.classList.add('videoLink', 'target-change');
                    }
                }
                const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
                const texts = [];
                while (walker.nextNode()) {
                    const node = walker.currentNode;
                    if (node.parentElement && node.parentElement.closest('a')) {
                        continue;
                    }
                    texts.push(node);
                }
                for (const node of texts) {
                    // HTML <br> already survives. Plain LF/CRLF must also become visible
                    // breaks, before URL detection, without guessing inside a URL path.
                    const lines = node.data.split(/\r\n?|\n/);
                    const frag = document.createDocumentFragment();
                    let changed = lines.length > 1;
                    lines.forEach((text, index) => {
                        if (index) {
                            frag.append(document.createElement('br'));
                        }
                        const linked = linkifyText(text);
                        if (linked) {
                            frag.append(linked);
                            changed = true;
                        }
                        else {
                            frag.append(text);
                        }
                    });
                    if (changed) {
                        node.replaceWith(frag);
                    }
                }
                return root;
            };
            util.httpLink = function (html) {
                const div = document.createElement('div');
                div.append(util.httpLinkFragment(html));
                return div.innerHTML;
            };
            util.getSleepPromise = function (sleepTime, label = 'sleep') {
                return function (result) {
                    return new Promise(resolve => {
                        window.setTimeout(() => {
                            return resolve(result);
                        }, sleepTime);
                    });
                };
            };
            util.isFirefox = () => navigator.userAgent.toLowerCase().indexOf('firefox') >= 0;
            return util;
        })();
        //@require bounce
        //@require css
        Object.assign(util, css);
        Object.assign(util, workerUtil);
        //@require nicoUtil
        Object.assign(util, nicoUtil);
        //@require netUtil
        //@require AdDecorationLoader
        Object.assign(util, netUtil);
        //@require textUtil
        Object.assign(util, textUtil);
        //@require reg
        MylistPocket.emitter = util.emitter = new Emitter();
        const ZenzaDetector = (function () {
            let isReady = false;
            let Zenza = null;
            const emitter = new Emitter();
            const initialize = function () {
                const onZenzaReady = () => {
                    isReady = true;
                    Zenza = window.ZenzaWatch;
                    Zenza.emitter.on('hideHover', () => {
                        util.emitter.emit('hideHover');
                    });
                    Zenza.emitter.on('csrfToken', (token) => {
                        util.emitter.emit('csrfToken', token);
                    });
                    let popup = document.getElementById('mylistPocket-popup');
                    let defaultContainer = document.getElementById('mylistPocketDomContainer');
                    defaultContainer.classList.add('zen-family');
                    let zenzaContainer;
                    Zenza.emitter.on('fullScreenStatusChange', (isFull) => {
                        if (isFull) {
                            if (!zenzaContainer) {
                                zenzaContainer = document.querySelector('.zenzaPlayerContainer');
                            }
                            zenzaContainer.appendChild(popup);
                        }
                        else {
                            defaultContainer.appendChild(popup);
                        }
                    });
                    emitter.emit('ready', Zenza);
                };
                if (window.ZenzaWatch && window.ZenzaWatch.ready) {
                    window.console.log('ZenzaWatch is Ready');
                    onZenzaReady();
                }
                else {
                    document.body.addEventListener('ZenzaWatchInitialize', function () {
                        window.console.log('ZenzaWatchInitialize MylistPocket');
                        onZenzaReady();
                    });
                }
            };
            const detect = function () {
                return new Promise(res => {
                    if (isReady) {
                        return res(Zenza);
                    }
                    emitter.on('ready', () => {
                        res(Zenza);
                    });
                });
            };
            return {
                initialize: initialize,
                detect: detect
            };
        })();
        //@require objUtil
        //@require StorageWriter
        //@require DataStorage
        const config = (() => {
            const DEFAULT_CONFIG = {
                debug: false,
                'videoInfo.openNewWindow': false,
                'mylist.enableAutoComment': true, // マイリストコメントに投稿者を入れる
                'responsive.matrix': false,
                'nicoad.hide': false,
                'ng.enable': false,
                'ng.owner': '',
                'ng.word': '',
                'ng.tag': '',
                'ng.syncZenza': false,
                'fav.owner': '',
                'fav.word': '',
                'fav.tag': ''
            };
            return new DataStorage(DEFAULT_CONFIG, {
                prefix: `${PRODUCT}_config`,
                ignoreExportKeys: [],
                readonly: !location || location.host !== 'www.nicovideo.jp',
                storage: localStorage
            });
        })();
        MylistPocket.broadcast = (function (config) {
            if (!window.BroadcastChannel) {
                return;
            }
            const broadcastChannel = new window.BroadcastChannel(PRODUCT);
            const onBroadcastMessage = async ({ data }) => {
                if (data?.type !== 'config-update' || !Object.hasOwn(config.default, data.key)) {
                    return;
                }
                const key = data.key;
                const previous = config.getValue(key);
                const value = await config.refresh(key);
                if (value === previous) {
                    return;
                }
                config.emit('update-' + key, value);
                config.emit('update', key, value, 'broadcast');
            };
            broadcastChannel.addEventListener('message', onBroadcastMessage);
            return {
                postMessage: (...args) => { broadcastChannel.postMessage(...args); }
            };
        })(config);
        config.on('update', (key, value, source) => {
            if (source === 'broadcast' || !Object.hasOwn(config.default, key)) {
                return;
            }
            MylistPocket.broadcast?.postMessage({ type: 'config-update', key, value, storage: 'local' });
        });
        MylistPocket.config = config;
        const CacheStorage = (function () {
            let PREFIX = PRODUCT + '_cache_';
            class CacheStorage {
                constructor(storage, gc = false) {
                    this._storage = storage;
                    this._memory = {};
                    if (gc) {
                        this.gc();
                    }
                    Object.keys(storage).forEach((key) => {
                        if (key.indexOf(PREFIX) === 0) {
                            this._memory[key] = storage[key];
                        }
                    });
                    this.gc = bounce.time(this.gc.bind(this), 100);
                }
                _readItem(key) {
                    let item;
                    try {
                        item = JSON.parse(this._storage[key]);
                    }
                    catch (e) {
                        delete this._memory[key];
                        this._storage.removeItem(key);
                        return null;
                    }
                    if (!item || typeof item !== 'object' || Array.isArray(item) ||
                        !Object.prototype.hasOwnProperty.call(item, 'data') ||
                        !(item.expiredAt === '' ||
                            (typeof item.expiredAt === 'number' && Number.isFinite(item.expiredAt)))) {
                        delete this._memory[key];
                        this._storage.removeItem(key);
                        return null;
                    }
                    return item;
                }
                gc(now = -1) {
                    const storage = this._storage;
                    now = now >= 0 ? now : Date.now();
                    Object.keys(storage).forEach(key => {
                        if (key.indexOf(PREFIX) !== 0) {
                            return;
                        }
                        const item = this._readItem(key);
                        if (!item || item.expiredAt === '' || item.expiredAt > now) {
                            return;
                        }
                        delete this._memory[key];
                        storage.removeItem(key);
                    });
                }
                setItem(key, data, expireTime) {
                    key = PREFIX + key;
                    const expiredAt = typeof expireTime === 'number' ? (Date.now() + expireTime) : '';
                    const cacheData = {
                        data: data,
                        type: typeof data,
                        expiredAt: expiredAt
                    };
                    this._memory[key] = cacheData;
                    let serialized;
                    try {
                        serialized = JSON.stringify(cacheData);
                        this._storage[key] = serialized;
                        this.gc();
                    }
                    catch (e) {
                        if (e.name === 'QuotaExceededError' ||
                            e.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
                            try {
                                // bounce.time is deferred and has no cancel/flush API.
                                CacheStorage.prototype.gc.call(this);
                                this._storage[key] = serialized;
                                this.gc();
                            }
                            catch (retryError) {
                                // Preserve best-effort persistence and the existing memory envelope.
                            }
                        }
                    }
                }
                getItem(key) {
                    key = PREFIX + key;
                    if (!(this._storage.hasOwnProperty(key) || this._storage[key] !== undefined)) {
                        return null;
                    }
                    const item = this._readItem(key);
                    if (!item) {
                        return null;
                    }
                    if (item.expiredAt === '' || item.expiredAt > Date.now()) {
                        return item.data;
                    }
                    return null;
                }
                removeItem(key) {
                    key = PREFIX + key;
                    delete this._memory[key];
                    if (this._storage.hasOwnProperty(key) || this._storage[key] !== undefined) {
                        this._storage.removeItem(key);
                    }
                }
                clear() {
                    const storage = this._storage;
                    this._memory = {};
                    Object.keys(storage).forEach((v) => {
                        if (v.indexOf(PREFIX) === 0) {
                            storage.removeItem(v);
                        }
                    });
                }
            }
            return CacheStorage;
        })();
        MylistPocket.debug.sessionCache = new CacheStorage(sessionStorage, true);
        MylistPocket.debug.localCache = new CacheStorage(localStorage, true);
        const WindowMessageEmitter = (function () {
            const emitter = new Emitter();
            const knownSource = [];
            const onMessage = (event) => {
                if (_.indexOf(knownSource, event.source) < 0 //&&
                //event.origin !== location.protocol + '//ext.nicovideo.jp'
                ) {
                    return;
                }
                try {
                    let data = JSON.parse(event.data);
                    if (data.id !== PRODUCT) {
                        return;
                    }
                    emitter.emit('onMessage', data.body, data.type);
                }
                catch (e) {
                    console.log('%cMylistPocket.Error: window.onMessage  - ', 'color: red; background: yellow', e, event);
                    console.log('%corigin: ', 'background: yellow;', event.origin);
                    console.log('%cdata: ', 'background: yellow;', event.data);
                    console.trace();
                }
            };
            emitter.addKnownSource = (win) => {
                knownSource.push(win);
            };
            window.addEventListener('message', onMessage);
            return emitter;
        })();
        //@require CrossDomainGate
        const CsrfTokenLoader = (() => {
            const cacheStorage = new CacheStorage(location.host === 'www.nicovideo.jp' ? localStorage : sessionStorage);
            const TIMEOUT = 10 * 1000;
            const CACHE_EXPIRE_TIME = 60 * 30 * 1000;
            class CsrfTokenLoader {
                static load() {
                    return new Promise((resolve, reject) => {
                        const cache = cacheStorage.getItem('csrfToken');
                        if (cacheStorage.getItem('csrfToken')) {
                            return resolve(cache);
                        }
                        let timeoutTimer = window.setTimeout(() => {
                            reject('timeout');
                        }, TIMEOUT);
                        return CsrfTokenLoader._getToken().then((token) => {
                            window.clearTimeout(timeoutTimer);
                            CsrfTokenLoader.saveToCache(token);
                            resolve(token);
                        }, (error) => {
                            window.clearTimeout(timeoutTimer);
                            reject(error);
                        });
                    });
                }
                static saveToCache(token) {
                    cacheStorage.setItem('csrfToken', token, CACHE_EXPIRE_TIME);
                }
                static _getToken() {
                    const url = 'https://www.nicovideo.jp/mylist_add/video/sm9';
                    const tokenReg = /NicoAPI\.token *= *["']([a-z0-9-]+)["'];/;
                    let m;
                    return fetch(url, { credentials: 'include', _format: 'text' })
                        .then(res => res.text())
                        .then(result => {
                        if ((m = tokenReg.exec(result))) {
                            const token = m[1];
                            return Promise.resolve(token);
                        }
                        else {
                            return Promise.reject('token parse error');
                        }
                    });
                }
            }
            util.emitter.on('csrfToken', (token) => {
                CsrfTokenLoader.saveToCache(token);
            });
            return CsrfTokenLoader;
        })();
        MylistPocket.debug.CsrfTokenLoader = CsrfTokenLoader;
        //@require OwnerSupplement
        const ThumbInfoLoader = (() => {
            // Task1147: ext.nicovideo.jp のトップは www へ転送されるようになったので、窓は /robots.txt に置く
            const GATE_URL = 'https://ext.nicovideo.jp/robots.txt';
            const BASE_URL = 'https://ext.nicovideo.jp/';
            const MESSAGE_ORIGIN = 'https://ext.nicovideo.jp/';
            const GATE_WAIT_MS = 8000;
            // Task1147: 窓がつながらない時の代わり（本体の ThumbInfoLoader と同じ。nvapi の動画情報を getthumbinfo の形にする）
            const loadThumbInfoByNvapi = async (watchId) => {
                if (!/(^|\.)nicovideo\.jp$/.test(location.hostname)) {
                    return { status: 'fail', code: 'FALLBACK_UNAVAILABLE', message: 'nvapi fallback is only available on nicovideo.jp' };
                }
                const res = await fetch(`https://nvapi.nicovideo.jp/v1/videos?watchIds=${encodeURIComponent(watchId)}`, {
                    credentials: 'include', headers: { 'X-Frontend-Id': '6', 'X-Frontend-Version': '0' }
                });
                const json = await res.json().catch(() => null);
                const v = json && json.data && json.data.items && json.data.items[0] && json.data.items[0].video;
                if (!res.ok || !v || typeof v.id !== 'string') {
                    return { status: 'fail', code: res.status === 404 ? 'NOT_FOUND' : 'FALLBACK_FAILED', message: `nvapi videos ${res.status}` };
                }
                const pad = (n) => String(n).padStart(2, '0');
                const date = new Date(v.registeredAt);
                const postedAt = Number.isNaN(date.getTime()) ? '' :
                    `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
                const owner = v.owner || {};
                const isChannel = v.id.startsWith('so') || owner.ownerType === 'channel' || !!v.isChannelVideo;
                const ownerId = String(owner.id == null ? '' : owner.id).replace(/^ch/, '');
                const blank = 'https://secure-dcdn.cdn.nimg.jp/nicoaccount/usericon/defaults/blank.jpg';
                const thumbnail = (v.thumbnail && (v.thumbnail.url || v.thumbnail.middleUrl)) || '';
                const count = v.count || {};
                const result = {
                    status: 'ok', _format: 'thumbInfo', _source: 'nvapi',
                    v: isChannel ? v.id : watchId, id: v.id, videoId: v.id, watchId: isChannel ? v.id : watchId,
                    originalVideoId: (!isChannel && watchId !== v.id) ? v.id : '', isChannel,
                    title: typeof v.title === 'string' ? v.title : null,
                    description: typeof v.shortDescription === 'string' ? v.shortDescription : '',
                    thumbnail: String(thumbnail), movieType: null,
                    lastResBody: typeof v.latestCommentSummary === 'string' ? v.latestCommentSummary : '',
                    duration: Number(v.duration) || 0, postedAt,
                    mylistCount: Number(count.mylist) || 0, viewCount: Number(count.view) || 0, commentCount: Number(count.comment) || 0,
                    tagList: []
                };
                if (ownerId) {
                    result.owner = isChannel ? {
                        type: 'channel', id: ownerId, linkId: `ch${ownerId}`, name: owner.name || '(非公開チャンネル)',
                        url: `https://ch.nicovideo.jp/ch${ownerId}`, icon: owner.iconUrl || blank
                    } : {
                        type: 'user', id: ownerId, linkId: `user/${ownerId}`, name: owner.name || '(非公開ユーザー)',
                        url: `https://www.nicovideo.jp/user/${ownerId}`, icon: owner.iconUrl || blank
                    };
                }
                return result;
            };
            const CACHE_EXPIRE_TIME = 60 * 60 * 1000;
            // Task1186: タグの無い nvapi の情報は短く持つ（窓がつながれば次からは窓のタグ付きの情報になる）
            const NVAPI_CACHE_EXPIRE_TIME = 2 * 60 * 1000;
            //const CACHE_EXPIRE_TIME = 60 * 1000;
            let gate = null;
            let cacheStorage = new CacheStorage(sessionStorage, true);
            let failedResult = {};
            // Task1185: Firefox では窓（ext の robots.txt）でスクリプトが動かず、毎回 8 秒待っていた（本体の ThumbInfoLoader と同じ直し方）。
            //  窓が使えるか分からない間は 1.5 秒で nvapi も同時に取って早い方を使い、窓が時間切れになったら以後は nvapi から取る。
            const FAST_FALLBACK_MS = 1500;
            let gateState = 'unknown';
            const fetchByGate = (watchId, options = {}) => {
                const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ?
                    AbortSignal.timeout(GATE_WAIT_MS) : undefined;
                return gate.fetch(`${BASE_URL}api/getthumbinfo/${watchId}`, signal ? { ...options, signal } : options)
                    .then((result) => { gateState = 'ok'; return result; }, (error) => { if (gateState !== 'ok') {
                    gateState = 'broken';
                } throw error; });
            };
            const fetchByNvapi = async (watchId) => {
                const result = await loadThumbInfoByNvapi(watchId);
                if (!result || result.status !== 'ok') {
                    throw result || { status: 'fail', code: 'FALLBACK_FAILED' };
                }
                return result;
            };
            // Task1186: nvapi の代わりの情報にはタグが無い。窓が遅れて返した時は、その結果でキャッシュを置き換える
            //  （以前は 1.5 秒を過ぎると nvapi が勝ち、タグの無い情報を 1 時間キャッシュしていた。大百科2648）。
            const fetchThumbInfo = (watchId, options = {}, onLateGate) => {
                if (gateState === 'broken') {
                    return fetchByNvapi(watchId).catch(() => fetchByGate(watchId, options));
                }
                if (gateState === 'ok') {
                    return fetchByGate(watchId, options).catch(async (e) => {
                        const fallback = await fetchByNvapi(watchId).catch(() => null);
                        if (fallback) {
                            return fallback;
                        }
                        throw e;
                    });
                }
                return new Promise((resolve, reject) => {
                    let settled = false, gateError = null, nvapiStarted = false, nvapiDone = false, gateDone = false;
                    const startNvapi = () => {
                        if (nvapiStarted || settled) {
                            return;
                        }
                        nvapiStarted = true;
                        fetchByNvapi(watchId).then(result => { if (!settled) {
                            settled = true;
                            resolve(result);
                        } }, () => { nvapiDone = true; if (gateDone && !settled) {
                            settled = true;
                            reject(gateError);
                        } });
                    };
                    const timer = setTimeout(startNvapi, FAST_FALLBACK_MS);
                    fetchByGate(watchId, options).then((result) => {
                        clearTimeout(timer);
                        if (!settled) {
                            settled = true;
                            resolve(result);
                            return;
                        }
                        if (onLateGate && result && result.status === 'ok') {
                            onLateGate(result);
                        }
                    }, (error) => {
                        clearTimeout(timer);
                        gateDone = true;
                        gateError = error;
                        if (!nvapiStarted) {
                            startNvapi();
                            return;
                        }
                        if (nvapiDone && !settled) {
                            settled = true;
                            reject(error);
                        }
                    });
                });
            };
            class ThumbInfoLoader {
                constructor() {
                    this._emitter = new Emitter();
                    gate = new CrossDomainGate({
                        baseUrl: GATE_URL,
                        origin: MESSAGE_ORIGIN,
                        type: 'thumbInfo',
                        messager: WindowMessageEmitter
                    });
                }
                _onMessage(data, type) {
                    if (type !== 'videoInfoLoader') {
                        return;
                    }
                    const info = data.message;
                    this.emit('load', info, 'THUMB_WATCH');
                }
                _parseXml(xmlText) {
                    return parseThumbInfo(xmlText);
                }
                async load(watchId, options = {}) {
                    const cacheKey = `thumbInfo_${watchId}`;
                    const cache = cacheStorage.getItem(cacheKey);
                    if (failedResult[`${watchId}`]) {
                        return Promise.reject({ data: failedResult[`${watchId}`], watchId });
                    }
                    if (cache) {
                        // 修正前にキャッシュされた投稿者情報の無いデータにも補完を適用する
                        return OwnerSupplement.supplementThumbInfo(cache);
                    }
                    let upgraded = false;
                    const onLateGate = (gateInfo) => {
                        upgraded = true;
                        Promise.resolve(OwnerSupplement.supplementThumbInfo(gateInfo))
                            .then(() => cacheStorage.setItem(cacheKey, gateInfo, CACHE_EXPIRE_TIME))
                            .catch(() => { });
                    };
                    const thumbInfo = await fetchThumbInfo(watchId, options, onLateGate)
                        .catch((e) => ({ status: 'fail', message: (e && e.message) || `gate.fetch('${watchId}') failed` }));
                    thumbInfo.fromCache = !!cache;
                    if (thumbInfo.status !== 'ok') {
                        failedResult[`${watchId}`] = thumbInfo;
                        return Promise.reject(thumbInfo);
                    }
                    // Task 069: 投稿者が退会・非公開扱い等の動画は getthumbinfo に user_id 等が無く、
                    // 表示処理（投稿者アイコンの src 設定）で例外になって「読み込み中」のまま
                    // 終わらなかった。広告APIから投稿者ID・名前を補い、補えなくても表示できる形にする。
                    await OwnerSupplement.supplementThumbInfo(thumbInfo);
                    if (!upgraded) {
                        cacheStorage.setItem(cacheKey, thumbInfo, thumbInfo._source === 'nvapi' ? NVAPI_CACHE_EXPIRE_TIME : CACHE_EXPIRE_TIME);
                    }
                    return thumbInfo;
                }
            }
            const loader = new ThumbInfoLoader();
            return {
                load: (watchId) => loader.load(watchId),
                loadOwnerInfo: async (watchId) => {
                    const info = await loader.load(watchId);
                    const owner = info.owner;
                    if (!owner) {
                        return {};
                    }
                    const lang = util.getPageLanguage();
                    const prefix = owner.type === 'user' ? '投稿者: ' : '提供: ';
                    const suffix = (owner.type === 'user' && lang.startsWith('ja')) ? ' さん' : '';
                    owner.linkId =
                        owner.id ?
                            (owner.type === 'user' ? `user/${owner.id}` : `ch${owner.id}`) :
                            '';
                    owner.localeName = `${prefix}${owner.name}${suffix}`;
                    return owner;
                }
            };
        })();
        MylistPocket.debug.ThumbInfoLoader = ThumbInfoLoader;
        const emitter = util.emitter;
        //@require MylistApiLoader
        class HoverMenu extends Emitter {
            constructor() {
                super();
                this._init();
            }
            _init() {
                this._view = document.querySelector('.mylistPocketHoverMenu');
                this._view.addEventListener('click', this._onClick.bind(this));
                this._view.addEventListener('auxclick', this._onClick.bind(this));
                if (location.host.includes('google')) {
                    this._view.addEventListener('mouseup', this._onContextMenu.bind(this));
                }
                document.addEventListener('scroll', () => this.hide(), true);
                window.addEventListener('resize', () => this.hide());
                document.addEventListener('keydown', e => { if (e.key === 'Escape') {
                    this.hide();
                } });
                this._view.addEventListener('mousedown', this._onMousedown.bind(this));
                this._view.addEventListener('contextmenu', this._onContextMenu.bind(this));
                this._onHoverEnd = bounce.time(this._onHoverEnd.bind(this), 500);
                document.body.addEventListener('mouseover', this._onHover.bind(this), { passive: true });
                document.body.addEventListener('mouseout', this._onMouseout.bind(this), { passive: true });
                document.body.addEventListener('mouseover', this._onHoverEnd, { passive: true });
                document.body.addEventListener('click', () => { this.hide(); }, { passive: true });
                util.emitter.on('hideHover', () => this.hide());
                this._x = this._y = 0;
                ZenzaDetector.detect().then(ZenzaWatch => {
                    this._isZenzaReady = true;
                    this.addClass('is-zenzaReady');
                    ZenzaWatch.emitter.on('DialogPlayerOpen', bounce.time(() => {
                        this.hide();
                    }, 1000));
                });
                this.toggleClass('is-otherDomain', location.host !== 'www.nicovideo.jp');
                this.toggleClass('is-guest', !util.isLogin());
                this._deflistButton = this._view.querySelector('.mylistPocketButton.deflist-add');
                MylistPocket.debug.hoverMenu = this._view;
            }
            toggleClass(className, v) {
                className.split(/ +/).forEach((c) => {
                    this._view.classList.toggle(c, v);
                });
            }
            addClass(className) { this.toggleClass(className, true); }
            removeClass(className) { this.toggleClass(className, false); }
            hide() {
                this._hoverElement = null;
                PocketHoverSurface.hide(this._view);
                this.removeClass('is-show');
            }
            show() {
                this.addClass('is-show');
            }
            moveTo(x, y) {
                this._x = x;
                this._y = y;
                this._view.style.left = x + 'px';
                this._view.style.top = y + 'px';
            }
            _onClick(e) {
                e.preventDefault();
                e.stopPropagation();
                const info = e.target.closest?.('[data-command="info"]');
                if (info && this._view.contains(info)) {
                    this._videoInfo(this._watchId);
                    this.hide();
                }
            }
            _onContextMenu(e) {
                e.preventDefault();
                e.stopPropagation();
            }
            _onMousedown(e) {
                const watchId = this._watchId;
                const target = e.target?.closest?.('.command');
                if (!target || !this._view.contains(target)) {
                    return;
                }
                const command = target.getAttribute('data-command');
                e.preventDefault();
                e.stopPropagation();
                if (command === 'info') {
                    return;
                }
                if (command === 'playlist-queue') {
                    this.emit('playlist-queue', watchId, this);
                }
                else {
                    if (e.button !== 0 || e.shiftKey) {
                        this._deflistRemove(watchId);
                    }
                    else {
                        this._deflist(watchId);
                    }
                }
            }
            _videoInfo(watchId) {
                this.emit('info', watchId || this._watchId, this);
            }
            _deflist(watchId) {
                this.emit('deflist-add', watchId || this._watchId, this);
            }
            _deflistRemove(watchId) {
                this.emit('deflist-remove', watchId || this._watchId, this);
            }
            _onHover(e) {
                if (this._view.contains(e.target)) {
                    return;
                }
                const target = this._isTargetElement(e);
                if (!target) {
                    return;
                }
                this._hoverElement = target;
            }
            _onHoverEnd(e) {
                const target = e.target.tagName === 'A' ? e.target : e.target.closest('a');
                if (!target || this._hoverElement !== target) {
                    return;
                }
                // Task 092: data-href・href・Google のリダイレクト用リンクから、最終的なリンク先の動画を解決する
                const ref = util.resolveNicoVideoLink(target);
                if (!ref) {
                    return;
                }
                const watchId = target.dataset.nicoVideoId || ref.watchId;
                const offset = target.getBoundingClientRect();
                if (target.classList.contains('noHoverMenu')) {
                    return;
                }
                if (!watchId || !watchId.match(/^[a-z0-9]+$/)) {
                    return;
                }
                if (watchId.indexOf('lv') === 0) {
                    return;
                }
                this._watchId = watchId;
                this.show();
                PocketHoverSurface.attach(this._view, target);
                const bounds = this._view.getBoundingClientRect();
                this.moveTo(offset.right - bounds.width / 2, offset.top + offset.height / 2 - bounds.height / 2);
            }
            _onMouseout(e) {
                if (this._hoverElement?.contains(e.relatedTarget)) {
                    return;
                }
                const target = this._isTargetElement(e);
                if (!target) {
                    return;
                }
                if (this._hoverElement === e.target) {
                    this._hoverElement = null;
                }
            }
            _isTargetElement(e) {
                const target = e.target.tagName === 'A' ? e.target : e.target.closest('a');
                if (!target) {
                    return false;
                }
                // Task 092: 以前は href の文字列のどこかに watch/〜・shorts/〜・nico.ms/〜 があれば対象にしていた
                // （Google の検索リンクの q= の中などでも当たる）。リンク先のホストとパスで判定する
                return util.resolveNicoVideoLink(target) ? target : false;
            }
            set isBusy(v) {
                this._isBusy = v;
                this.toggleClass('is-busy', v);
            }
            get isBusy() {
                return !!this._isBusy;
            }
            notifyBeginDeflistUpdate( /*watchId*/) {
                this.addClass('is-deflistUpdating');
            }
            notifyEndDeflistUpdate(result) {
                this.addClass('is-deflistSuccess');
                window.setTimeout(() => { this.removeClass('is-deflistSuccess'); }, 3000);
                this._deflistButton.setAttribute('data-result', result.message || '登録しました');
                this.removeClass('is-deflistUpdating');
            }
            notifyFailDeflistUpdate(result) {
                this.addClass('is-deflistFail');
                window.setTimeout(() => { this.removeClass('is-deflistFail'); }, 3000);
                this._deflistButton.setAttribute('data-result', result.message || '登録失敗');
                this.removeClass('is-deflistUpdating');
            }
        }
        class VideoInfoView extends Emitter {
            constructor({ host, tpl }) {
                super();
                this._host = host;
                this._tpl = tpl;
                this._slot = {};
                this._baseConfig = config;
                this._config = config.namespace('videoInfo');
                this._mylistConfig = config.namespace('mylist');
                const ngConfig = this._ngConfig = config.namespace('ng');
                const favConfig = this._favConfig = config.namespace('fav');
                this._nicoadConfig = config.namespace('nicoad');
                const { ngChecker, favChecker } = initNgChecker({ ngConfig, favConfig });
                this._ngChecker = ngChecker;
                this._favChecker = favChecker;
            }
            _initialize() {
                if (this._isInitialized) {
                    return;
                }
                const host = this._host;
                const tpl = this._tpl;
                this._shadowRoot = util.attachShadowDom({ host, tpl });
                Array.prototype.forEach.call(this._host.querySelectorAll('*'), (elm) => {
                    //this._host.querySelectorAll('*').forEach((elm) => {
                    const slot = elm.getAttribute('slot');
                    if (!slot) {
                        return;
                    }
                    //const type = elm.getAttribute('data-type') || 'string';
                    this._slot[slot] = elm;
                });
                this._rootDom = this._shadowRoot.querySelector('.root');
                this._hostDom = this._host;
                this._rootDom.addEventListener('mousedown', (e) => { e.stopPropagation(); });
                this._shadowRoot.addEventListener('mousedown', (e) => { e.stopPropagation(); });
                this._rootDom.querySelector('.setting-panel-main').addEventListener('click', (e) => {
                    e.stopPropagation();
                });
                this._initSettingPanel();
                const updateNgEnable = (v) => { this.toggleClass('is-ng-enable', v); };
                updateNgEnable(this._ngConfig.props.enable);
                this._ngConfig.onkey('enable', updateNgEnable);
                this._rootDom.addEventListener('click', this._onClick.bind(this));
                this._boundOnBodyMouseDown = this._onBodyMouseDown.bind(this);
                MylistPocket.debug.view = this;
                util.emitter.on('hideHover', () => {
                    this.hide();
                });
                const debUpdateFavNg = bounce.time(this._updateFavNg.bind(this), 100);
                this._ngConfig.on('update', debUpdateFavNg);
                this._favConfig.on('update', debUpdateFavNg);
                //this._mylistConfig.on('update', debUpdateFavNg);
                ZenzaDetector.detect().then(() => {
                    this._isZenzaReady = true;
                    this.addClass('is-zenzaReady');
                    // Card metadata can arrive before ZenzaWatch is ready; preserve
                    // existing DOM and upgrade its native links as soon as it is.
                    PocketDescriptionCard.enableZenzaLinks(this._hostDom);
                    window.ZenzaWatch.emitter.on('DialogPlayerOpen', bounce.time(() => {
                        this.hide();
                    }, 1000));
                });
                this._videoInfoArea = this._rootDom.querySelector('.video-info');
                this._deflistButton =
                    this._rootDom.querySelector('.mylistPocketButton.deflist-add');
                this.toggleClass('is-otherDomain', location.host !== 'www.nicovideo.jp');
                this.toggleClass('is-firefox', util.isFirefox());
                // Task 079: 念のため、連携部品がまだ無い時は飛ばす（初期化の失敗で
                // 情報パネル全体が開けなくなるのを防ぐ）。
                // The old description used a.videoLink. Task950 now replaces each
                // linked video with one .mpp-video-card, so keep the optional NG/fav
                // observer attached to both representations (one match per video).
                MylistPocket.external && MylistPocket.external.observe({
                    query: 'a.videoLink, .mpp-video-card',
                    container: this._hostDom.querySelector('.description'),
                });
                this._isInitialized = true;
            }
            _initSettingPanel() {
                const onSettingFormChange = this._onSettingFormChange.bind(this);
                const refresh = () => {
                    Array.from(this._rootDom.querySelectorAll('.setting-form')).forEach(elm => {
                        const name = elm.getAttribute('data-config-name');
                        if (!name) {
                            return;
                        }
                        const namespace = elm.getAttribute('data-config-namespace') || '';
                        let config = this._config;
                        switch (namespace) {
                            case 'ng':
                                config = this._ngConfig;
                                break;
                            case 'fav':
                                config = this._favConfig;
                                break;
                            case 'mylist':
                                config = this._mylistConfig;
                                break;
                            case 'nicoad':
                                config = this._nicoadConfig;
                                break;
                            default:
                                config = this._baseConfig;
                        }
                        const tagName = (elm.tagName.toLowerCase()).toLowerCase();
                        if (tagName === 'input') {
                            const type = (elm.type || '').toLowerCase();
                            switch (type) {
                                case 'checkbox':
                                    elm.checked = !!config.props[name];
                                    break;
                                default:
                                    elm.value = config.props[name];
                                    break;
                            }
                        }
                        else if (tagName === 'select' || tagName === 'textarea') {
                            elm.value = config.props[name];
                        }
                        elm.removeEventListener('change', onSettingFormChange);
                        elm.addEventListener('change', onSettingFormChange);
                    });
                };
                const onUpdate = bounce.time(refresh, 100);
                const syncZenza = bounce.time(() => {
                    if (!this._ngConfig.props.syncZenza || !this._isZenzaReady) {
                        return;
                    }
                    window.ZenzaWatch.config.setValue('videoTagFilter', this._ngConfig.props.tag);
                    window.ZenzaWatch.config.setValue('videoOwnerFilter', this._ngConfig.props.owner);
                }, 1000);
                refresh();
                this._config.onkey('openNewWindow', () => this._updateLinkTargets());
                this._config.on('update', onUpdate);
                this._favConfig.on('update', onUpdate);
                this._ngConfig.on('update', () => {
                    onUpdate();
                    syncZenza();
                });
            }
            _onSettingFormChange(e) {
                const elm = e.target;
                const name = elm.getAttribute('data-config-name');
                if (!name) {
                    return;
                }
                const namespace = elm.getAttribute('data-config-namespace') || '';
                let config = this._config;
                switch (namespace) {
                    case 'ng':
                        config = this._ngConfig;
                        break;
                    case 'fav':
                        config = this._favConfig;
                        break;
                    case 'mylist':
                        config = this._mylistConfig;
                        break;
                    case 'nicoad':
                        config = this._nicoadConfig;
                        break;
                    default:
                        config = this._baseConfig;
                }
                const tagName = (elm.tagName.toLowerCase()).toLowerCase();
                if (tagName === 'input') {
                    const type = (elm.type || '').toLowerCase();
                    switch (type) {
                        case 'checkbox':
                            config.props[name] = elm.checked;
                            break;
                        default:
                            config.props[name] = elm.value;
                            break;
                    }
                }
                else if (tagName === 'select' || tagName === 'textarea') {
                    config.props[name] = elm.value;
                }
            }
            toggleClass(className, v) {
                className.split(/ +/).forEach((c) => {
                    this._rootDom.classList.toggle(c, v);
                    this._hostDom.classList.toggle(c, v);
                });
            }
            addClass(className) { this.toggleClass(className, true); }
            removeClass(className) { this.toggleClass(className, false); }
            bind(videoInfo) {
                this._videoInfo = videoInfo;
                if (videoInfo.status === 'ok') {
                    this._bindSuccess(videoInfo);
                }
                else {
                    this._bindFail(videoInfo);
                }
                window.setTimeout(() => {
                    this.removeClass('is-loading');
                }, 0);
            }
            _onClick(e) {
                const t = e.target;
                const elm = t.classList.contains('command') ?
                    t : e.target.closest('.command');
                if (!elm) {
                    return;
                }
                // 簡易 throttle
                if (elm.classList.contains('is-active')) {
                    return;
                }
                elm.classList.add('is-active');
                window.setTimeout(() => { elm.classList.remove('is-active'); }, 500);
                e.preventDefault();
                e.stopPropagation();
                const command = elm.getAttribute('data-command');
                const param = elm.getAttribute('data-param');
                switch (command) {
                    case 'toggle-setting':
                        this.toggleSettingPanel();
                        break;
                    case 'add-ng-tag':
                    case 'add-fav-tag':
                    case 'toggle-ng-tag':
                    case 'toggle-fav-tag':
                        {
                            const tag = elm.getAttribute('data-tag') || '';
                            if (!tag) {
                                break;
                            }
                            this.emit('command', command, {
                                watchId: this._videoInfo.watchId,
                                value: tag
                            }, this);
                        }
                        break;
                    case 'add-ng-owner':
                    case 'add-fav-owner':
                    case 'toggle-ng-owner':
                    case 'toggle-fav-owner':
                        {
                            let owner = (this._videoInfo.isChannel ? 'ch' : '') +
                                this._videoInfo.ownerId + '#' + this._videoInfo.ownerName;
                            this.emit('command', command, {
                                watchId: this._videoInfo.watchId,
                                value: owner
                            }, this);
                        }
                        break;
                    case 'mylist-comment-open':
                        this.emit('command', command, this._videoInfo.watchId);
                        break;
                    case 'close':
                        this.hide();
                        break;
                    default:
                        this.emit('command', command, param, this);
                }
            }
            _updateFavNg() {
                if (!this._isInitialized) {
                    return;
                }
                if (!this._videoInfo || this._videoInfo.status !== 'ok') {
                    return;
                }
                const videoInfo = this._videoInfo;
                const ownerInfo = this._rootDom.querySelector('.owner-info');
                ownerInfo.classList.toggle('is-favorited', this._favChecker.isMatchOwner(videoInfo.owner));
                ownerInfo.classList.toggle('is-ng', this._ngChecker.isMatchOwner(videoInfo.owner));
                Array.prototype.forEach.call(this._rootDom.querySelectorAll('.tag-container'), (elm) => {
                    const tag = elm.getAttribute('data-tag');
                    elm.classList.toggle('is-favorited', this._favChecker.isMatchTag(tag));
                    elm.classList.toggle('is-ng', this._ngChecker.isMatchTag(tag));
                });
            }
            toggleSettingPanel() {
                this.toggleClass('is-setting');
            }
            _onBodyMouseDown() {
                document.body.removeEventListener('mousedown', this._boundOnBodyMouseDown);
                this.hide();
            }
            reset() {
                this._descriptionCardsGeneration = (this._descriptionCardsGeneration || 0) + 1;
                this._initialize();
                window.setTimeout(() => { this._videoInfoArea.scrollTop = 0; }, 0);
                this.removeClass('noclip');
                this.addClass('is-loading');
            }
            show() {
                this.addClass('show');
                document.body.addEventListener('mousedown', this._boundOnBodyMouseDown);
            }
            hide() {
                this._descriptionCardsGeneration = (this._descriptionCardsGeneration || 0) + 1;
                this._videoInfoArea.scrollTop = 0;
                this.removeClass('show is-ok is-fail noclip is-setting');
            }
            _bindSuccess(videoInfo) {
                const toCamel = (p) => {
                    return p.replace(/-./g, (s) => { return s.charAt(1).toUpperCase(); });
                };
                Object.keys(this._slot).forEach((key) => {
                    const camelKey = toCamel(key);
                    const data = videoInfo[camelKey];
                    const elm = this._slot[key];
                    const type = elm.getAttribute('data-type') || 'string';
                    switch (type) {
                        case 'html':
                            this._createDescription(elm, data);
                            break;
                        case 'int':
                            {
                                let i = parseInt(data, 10);
                                i = (i.toLocaleString ? i.toLocaleString() : i);
                                elm.textContent = i;
                            }
                            break;
                        case 'link':
                            elm.href = data;
                            break;
                        case 'image':
                            // Task 069: data が無い場合に例外で表示処理全体が止まらないようにする
                            elm.src = (data || 'https://secure-dcdn.cdn.nimg.jp/nicoaccount/usericon/defaults/blank.jpg').replace('http:', 'https:');
                            break;
                        case 'date':
                            elm.textContent = data.toLocaleString();
                            break;
                        default:
                            elm.textContent = data;
                    }
                });
                this._renderTags(videoInfo);
                Array.prototype.forEach.call(this._rootDom.querySelectorAll('.command-watch-id'), elm => {
                    elm.setAttribute('data-param', videoInfo.watchId);
                });
                Array.prototype.forEach.call(this._rootDom.querySelectorAll('.command-video-id'), elm => {
                    elm.setAttribute('data-param', videoInfo.videoId);
                });
                this._updateLinkTargets();
                this._updateFavNg();
                this.toggleClass('is-channel', videoInfo.isChannel);
                this.addClass('is-ok');
                this.removeClass('is-fail');
                window.setTimeout(() => { this.addClass('noclip'); }, 800);
            }
            _updateLinkTargets() {
                const target = this._config.props.openNewWindow ? '_blank' : '_self';
                for (const link of this._host.querySelectorAll('a.target-change')) {
                    link.target = target;
                    link.relList.add('noopener');
                }
                for (const link of this._rootDom.querySelectorAll('a.tag')) {
                    link.target = target;
                }
            }
            _renderTags(videoInfo) {
                const df = document.createDocumentFragment();
                //Array.prototype.forEach.call(this._host.querySelectorAll('.tag'), t => { t.remove(); });
                videoInfo.tags.forEach((tag) => {
                    df.appendChild((this._createTagSlot(tag, videoInfo)));
                });
                const videoTags = this._rootDom.querySelector('.video-tags');
                videoTags.innerHTML = '';
                videoTags.appendChild(df);
                this._updateNicodicMarks(videoInfo.tags, videoTags);
            }
            /**
             * Task1186: 窓（getthumbinfo）の代わりに nvapi から取った情報にはタグが無い。
             * 開いたポップアップのために読んだ視聴ページのタグで、空のタグ欄だけを埋める。
             */
            updateTags(videoInfo, tags) {
                if (this._videoInfo !== videoInfo || !Array.isArray(tags) || !tags.length ||
                    !videoInfo._rawData || (videoInfo.tags && videoInfo.tags.length) ||
                    !this._hostDom.classList.contains('show')) {
                    return;
                }
                videoInfo._rawData.tags = tags.map((tag) => ({ text: tag.text, isLocked: !!tag.lock }));
                this._renderTags(videoInfo);
                this._updateLinkTargets();
                this._updateFavNg();
            }
            updateDescription(videoInfo, html) {
                const elm = this._slot && this._slot.description;
                if (this._videoInfo !== videoInfo || typeof html !== 'string' ||
                    !elm || !elm.isConnected || !this._hostDom.classList.contains('show')) {
                    return;
                }
                if (videoInfo._rawData) {
                    videoInfo._rawData.description = html;
                }
                this._createDescription(elm, html);
            }
            _createDescription(elm, data) {
                // The description uses DOM links (Task092). Reuse the playlist-style
                // metadata layout, not the old hard-coded "video deleted" thumbnails.
                const generation = (this._descriptionCardsGeneration || 0) + 1;
                this._descriptionCardsGeneration = generation;
                const ownerVideoInfo = this._videoInfo;
                elm.textContent = '';
                elm.append(util.httpLinkFragment(data));
                const cards = [];
                for (const link of Array.from(elm.querySelectorAll('a.videoLink'))) {
                    const ref = util.resolveNicoVideoLink(link);
                    if (!ref) {
                        continue;
                    }
                    const card = PocketDescriptionCard.make(document, ref.watchId, ref.canonicalUrl, link.textContent, this._isZenzaReady);
                    if (!card) {
                        continue;
                    }
                    link.replaceWith(card.root);
                    cards.push(card);
                }
                // An old popup's response must never change a newer popup's cards.
                // Fetch only after a user opened information, max 3 thumb requests
                // concurrently; one existing NicoAd batch serves all successful cards.
                const isCurrent = () => generation === this._descriptionCardsGeneration &&
                    this._videoInfo === ownerVideoInfo && elm.isConnected &&
                    this._hostDom.classList.contains('show');
                PocketDescriptionCard.hydrate(cards, {
                    loadInfo: (id) => ThumbInfoLoader.load(id),
                    loadDecoration: (ids) => AdDecorationLoader.load(ids),
                    loadExtra: (id) => PocketCardMetadataLoader.load(id),
                    installImage: (image, thumbnail, owned, info) => PocketThumbnail.install(image, PocketThumbnail.metadataUrls(thumbnail, PocketThumbnail.legacyUrls(info.thumbnail, util.hasLargeThumbnail(info.videoId || info.id || ''))), owned),
                    isCurrent
                }).catch((error) => window.console.warn('MylistPocket: 説明文カードの取得に失敗', error));
            }
            /**
             * Task 079b: タグの「？」を、大百科の記事があるタグだけ別の色にする。
             * ZenzaWatch本体のタグ欄（TagListView._updateNicodicIcons, Task 044〜047）と
             * 同じ仕組み。記事の有無は ZenzaWatch が公開している NicodicArticleLoader
             * （大百科の記事ページのHTTPステータスで判定・1日キャッシュ）に問い合わせ、
             * 分かったものから <zenza-tag-item-menu> の data-has-nicodic を書き換える
             * （この要素は属性の変化を拾って見た目を変える）。ZenzaWatch が無い時は何もしない。
             */
            _updateNicodicMarks(tags = [], container = null) {
                const loader = window.ZenzaWatch && window.ZenzaWatch.api &&
                    window.ZenzaWatch.api.NicodicArticleLoader;
                if (!loader || !container || !tags.length) {
                    return;
                }
                const generation = (this._nicodicGeneration = (this._nicodicGeneration || 0) + 1);
                const names = tags.map(tag => tag.text).filter(name => name);
                Promise.resolve(loader.checkAll(names, (name, hasDic) => {
                    if (generation !== this._nicodicGeneration || !hasDic) {
                        return;
                    }
                    for (const item of container.querySelectorAll('.tag-container')) {
                        if (item.getAttribute('data-tag') !== name) {
                            continue;
                        }
                        const menu = item.querySelector('.tagItemMenu');
                        if (menu) {
                            menu.dataset.hasNicodic = '1';
                        }
                    }
                })).catch(e => window.console.warn('MylistPocket: 大百科の有無を調べられませんでした', e));
            }
            _bindFail(videoInfo) {
                this._slot['error-description'].textContent =
                    `動画情報の取得に失敗しました (${videoInfo.description})`;
                this.addClass('is-fail');
                this.removeClass('is-ok');
            }
            _createTagSlot(tag, { isChannel, owner }) {
                const text = tag.text;
                const lock = tag.isLocked ? 'is-locked' : '';
                const span = document.createElement('span');
                const ownerId = owner ? owner.id : '';
                const a = document.createElement('a');
                const target = this._config.props.openNewWindow ? '_blank' : '_self';
                a.textContent = tag.text;
                a.className = `tag ${lock}`;
                a.target = target;
                a.rel = 'noopener';
                a.href = `https://www.nicovideo.jp/tag/${encodeURIComponent(text)}`;
                span.appendChild(a);
                if (isChannel) {
                    const ch = document.createElement('a');
                    const target = this._config.props.openNewWindow ? '_blank' : '_self';
                    ch.textContent = '[ch]';
                    ch.className = `tag ${lock} channel-search`;
                    ch.target = target;
                    ch.rel = 'noopener';
                    ch.title = 'チャンネル検索';
                    //ch.href      = `http://ch.nicovideo.jp/search/${encodeURIComponent(text)}?channel_id=ch${ownerId}&type=video&mode=t`;
                    ch.href = `https://ch.nicovideo.jp/search/${encodeURIComponent(text)}?type=video&mode=t`;
                    span.appendChild(ch);
                }
                const fav = document.createElement('button');
                fav.className = 'add-fav-button command';
                fav.setAttribute('data-command', 'toggle-fav-tag');
                fav.setAttribute('data-tag', tag.text);
                fav.innerHTML = '★'; //'&#8416;'; // &#x2716;
                span.appendChild(fav);
                const bt = document.createElement('button');
                bt.className = 'add-ng-button command';
                bt.setAttribute('data-command', 'toggle-ng-tag');
                bt.setAttribute('data-tag', tag.text);
                bt.innerHTML = '&#x2716;'; //'&#8416;'; // &#x2716;
                span.appendChild(bt);
                // Task1165: ロックされたタグは、本体と同じく大百科の四角の外側1pxを黄色にする（部品の data-locked で切り替わる）
                const menu = `<zenza-tag-item-menu
          class="tagItemMenu"
          data-text="${encodeURIComponent(text)}"
          data-has-nicodic="0"${tag.isLocked ? `
          data-locked="1"` : ''}
        ></zenza-tag-item-menu>`;
                span.insertAdjacentHTML('afterbegin', menu);
                span.className = 'tag-container';
                span.setAttribute('data-tag', tag.text);
                span.slot = 'tag';
                return span;
            }
            notifyBeginDeflistUpdate( /*watchId*/) {
                this.addClass('is-deflistUpdating');
            }
            notifyEndDeflistUpdate(result) {
                this.addClass('is-deflistSuccess');
                window.setTimeout(() => { this.removeClass('is-deflistSuccess'); }, 3000);
                this._deflistButton.setAttribute('data-result', result.message || '登録しました');
                this.removeClass('is-deflistUpdating');
            }
            notifyFailDeflistUpdate(result) {
                this.addClass('is-deflistFail');
                window.setTimeout(() => { this.removeClass('is-deflistFail'); }, 3000);
                this._deflistButton.setAttribute('data-result', result.message || '登録失敗');
                this.removeClass('is-deflistUpdating');
            }
        }
        class VideoInfo {
            static createByThumbInfo(thumbInfo) {
                const candidates = PocketThumbnail.legacyUrls(thumbInfo.thumbnail, util.hasLargeThumbnail(thumbInfo.videoId));
                const thumbnail = candidates[0] || thumbInfo.thumbnail || '';
                const owner = thumbInfo.owner || {};
                const isChannel = thumbInfo.isChannel;
                const rawData = {
                    status: thumbInfo.status,
                    videoId: thumbInfo.id,
                    watchId: thumbInfo.v,
                    videoTitle: thumbInfo.title,
                    videoThumbnail: thumbnail,
                    uploadDate: thumbInfo.postedAt,
                    duration: textUtil.secToTime(thumbInfo.duration),
                    viewCounter: thumbInfo.viewCount,
                    mylistCounter: thumbInfo.mylistCount,
                    commentCounter: thumbInfo.commentCount,
                    description: thumbInfo.description,
                    lastResBody: thumbInfo.lastResBody,
                    isChannel,
                    ownerId: owner.id,
                    ownerName: owner.name,
                    ownerIcon: owner.icon,
                    tags: thumbInfo.tagList.map((tag) => { return { text: tag.text, isLocked: tag.lock }; })
                };
                return new VideoInfo(rawData);
            }
            constructor(rawData) {
                this._rawData = rawData;
            }
            get status() { return this._rawData.status; }
            get videoId() { return this._rawData.videoId; }
            get watchId() { return this._rawData.watchId; }
            get originalVideoId() {
                return (!this.isChannel && this.videoId !== this.watchId) ? this.videoId : '';
            }
            get videoTitle() { return this._rawData.videoTitle; }
            get videoThumbnail() { return this._rawData.videoThumbnail; }
            get description() { return this._rawData.description; }
            get duration() { return this._rawData.duration; }
            get owner() {
                return {
                    type: this.isChannel ? 'channel' : 'user',
                    id: this.ownerId,
                    linkId: this.ownerId ? (this.isChannel ? `ch${this.ownerId}` : `user/${this.ownerId}`) : 'xx',
                    name: this.ownerName,
                    icon: this.ownerIcon
                };
            }
            get ownerPageLink() {
                const ownerId = this.ownerId;
                if (!ownerId) {
                    return '#';
                }
                if (this.isChannel) {
                    return `${protocol}//ch.nicovideo.jp/ch${ownerId}`;
                }
                else {
                    return `${protocol}//www.nicovideo.jp/user/${ownerId}`;
                }
            }
            get ownerIcon() { return this._rawData.ownerIcon; }
            get ownerName() { return this._rawData.ownerName; }
            get localeOwnerName() {
                if (this.isChannel) {
                    return this.ownerName;
                }
                else {
                    // TODO: 言語依存
                    if (!this.ownerId) {
                        return this.ownerName || '(投稿者情報なし)';
                    }
                    return this.ownerName + ' さん';
                }
            }
            get ownerId() { return this._rawData.ownerId; }
            get isChannel() { return this._rawData.isChannel; }
            get uploadDate() { return new Date(this._rawData.uploadDate); }
            get viewCounter() { return this._rawData.viewCounter; }
            get mylistCounter() { return this._rawData.mylistCounter; }
            get commentCounter() { return this._rawData.commentCounter; }
            get lastResBody() { return this._rawData.lastResBody; }
            get tags() { return this._rawData.tags; }
        }
        const deflistAdd = (watchId) => {
            const enableAutoComment = config.props.mylist.enableAutoComment;
            if (location.host === 'www.nicovideo.jp') {
                return (() => {
                    if (!enableAutoComment) {
                        return Promise.resolve({});
                    }
                    return ThumbInfoLoader.load(watchId);
                })().then((info) => {
                    const originalVideoId = info.originalVideoId ?
                        `元動画: ${info.originalVideoId}` : '';
                    const description = enableAutoComment ?
                        `投稿者: ${info.owner.name} ${info.owner.linkId} ${originalVideoId}` : '';
                    return MylistApiLoader.addDeflistItem(watchId, description);
                });
            }
            let zenza;
            // The authenticated Zenza bridge uses the current watch-later API.
            // Its add/remove requests do not use the retired mylist-page CSRF token.
            return ZenzaDetector.detect().then((z) => {
                zenza = z;
            }).then(() => {
                if (!enableAutoComment) {
                    return {};
                }
                return ThumbInfoLoader.load(watchId);
            }).then((info) => {
                if (!enableAutoComment) {
                    return zenza.external.deflistAdd({ watchId });
                }
                const originalVideoId = info.originalVideoId ?
                    `元動画: ${info.originalVideoId}` : '';
                const description = enableAutoComment ?
                    `投稿者: ${info.owner.name} ${info.owner.linkId} ${originalVideoId}` : '';
                return zenza.external.deflistAdd({ watchId, description });
            });
        };
        const deflistRemove = (watchId) => {
            if (location.host === 'www.nicovideo.jp') {
                return MylistApiLoader.removeDeflistItem(watchId);
            }
            let zenza;
            // The authenticated Zenza bridge uses the current watch-later API.
            // Its add/remove requests do not use the retired mylist-page CSRF token.
            return ZenzaDetector.detect().then((z) => {
                zenza = z;
            }).then(() => {
                return zenza.external.deflistRemove({ watchId });
            });
        };
        class MatchChecker {
            constructor({ word = '', tag = '', owner = '' }) {
                this.init({ word, tag, owner });
            }
            init({ word, tag, owner }) {
                this._tag = [];
                tag.split(/[\r\n]+/).forEach((t) => {
                    if (t) {
                        this._tag.push(t.trim());
                    }
                });
                this._tag = _.uniq(this._tag);
                let wordTmp = [];
                this._word = null;
                word.split(/[\r\n]+/).forEach((w) => {
                    if (w) {
                        wordTmp.push(util.escapeRegs(w.trim()));
                    }
                });
                wordTmp = _.uniq(wordTmp);
                if (wordTmp.length > 0) {
                    this._word = new RegExp('(' + wordTmp.join('|') + ')', 'i');
                }
                this._userId = [];
                this._channelId = [];
                owner.split(/[\r\n]+/).forEach((o) => {
                    if (typeof o === 'string') {
                        const id = o.split('#')[0].trim();
                        if (id.startsWith('ch')) {
                            this._channelId.push(parseInt(id.substring(2)));
                        }
                        else {
                            this._userId.push(parseInt(id));
                        }
                    }
                });
                this._userId = _.uniq(this._userId);
                this._channelId = _.uniq(this._channelId);
            }
            isMatch(data) {
                if (this._isMatchTag(data.tagList)) {
                    return true;
                }
                if (this._isMatchOwner(data.owner)) {
                    return true;
                }
                if (this._isMatchWord({ title: data.title, description: data.description })) {
                    return true;
                }
            }
            _isMatchTag(tagList = []) {
                if (this._tag.length < 1) {
                    return false;
                }
                const tagTmp = [];
                tagList.forEach(t => { if (t) {
                    tagTmp.push(util.escapeRegs(t.trim ? t.trim() : t.text.trim()));
                } });
                const tagReg = new RegExp(' (' + tagTmp.join('|') + ') ', 'i');
                const _tag = ' ' + this._tag.join(' ') + ' ';
                return tagReg.test(_tag);
            }
            _isMatchOwner(owner) {
                const _id = owner.type === 'user' ? this._userId : this._channelId;
                return _id.includes(parseInt(owner.id, 10));
            }
            _isMatchWord({ title, description }) {
                if (!this._word) {
                    return false;
                }
                return this._word.test(title) || this._word.test(description);
            }
            isMatchTag(tag) {
                return this._isMatchTag([tag]);
            }
            isMatchOwner(owner) {
                return this._isMatchOwner(owner);
            }
        }
        class NgChecker extends MatchChecker {
            isNg(data) {
                return super.isMatch(data);
            }
        }
        const initDom = () => {
            util.addStyle(__css__);
            const f = document.createElement('div');
            f.id = 'mylistPocketDomContainer';
            f.innerHTML = __tpl__;
            document.body.appendChild(f);
        };
        const initZenzaBridge = () => {
            ZenzaDetector.initialize();
        };
        const createVideoInfoView = () => {
            const host = document.getElementById('mylistPocket-popup');
            const tpl = document.getElementById('mylistPocket-popup-template');
            const vv = new VideoInfoView({ host, tpl });
            return vv;
        };
        const createVideoInfoLoader = (vv) => {
            let requestGeneration = 0;
            const onVideoInfoLoad = (thumbInfo, requestedWatchId, generation) => {
                if (generation !== requestGeneration) {
                    return;
                }
                const vi = VideoInfo.createByThumbInfo(thumbInfo);
                vv.bind(vi);
                const image = vv._slot && vv._slot['video-thumbnail'];
                if (!image) {
                    return;
                }
                const hasLarge = util.hasLargeThumbnail(thumbInfo.videoId || thumbInfo.id || requestedWatchId);
                const legacy = PocketThumbnail.legacyUrls(thumbInfo.thumbnail, hasLarge);
                const isCurrent = () => generation === requestGeneration &&
                    vv._videoInfo === vi && image.isConnected &&
                    (!vv._hostDom || vv._hostDom.classList.contains('show'));
                // The old thumbnail remains visible immediately. High-quality metadata
                // is requested only for an explicitly opened popup, not for all cards.
                PocketThumbnail.install(image, legacy, isCurrent);
                PocketThumbnail.getPresentation(vi.watchId || requestedWatchId, (url, options) => netUtil.fetch(url, options), location.hostname).then((metadata) => {
                    if (!isCurrent()) {
                        return;
                    }
                    if (metadata.urls.length) {
                        PocketThumbnail.install(image, [...metadata.urls, ...legacy], isCurrent);
                    }
                    // getthumbinfo removes both <br> and anchor boundaries. Render the
                    // original watch description via the existing sanitizer/linkifier.
                    if (metadata.description !== null) {
                        vv.updateDescription(vi, metadata.description);
                    }
                    if (metadata.tags) {
                        vv.updateTags(vi, metadata.tags);
                    }
                }).catch(() => { });
            };
            const onVideoInfoFail = (generation) => {
                if (generation !== requestGeneration) {
                    return;
                }
                vv.bind({ status: 'fail', description: '通信失敗' });
            };
            return (watchId) => {
                const generation = ++requestGeneration;
                vv.reset();
                vv.show();
                return ThumbInfoLoader.load(watchId, { expireTime: 60 * 60 * 1000 })
                    .then((thumbInfo) => onVideoInfoLoad(thumbInfo, watchId, generation))
                    // A synchronous display failure in the resolved handler must also
                    // dismiss the loading state, not leave the information popup spinning.
                    .catch(() => onVideoInfoFail(generation));
            };
        };
        const createCommandDispatcher = ({ infoView }) => {
            const info = createVideoInfoLoader(infoView);
            const ngConfig = config.namespace('ng');
            const favConfig = config.namespace('fav');
            const { ngChecker, favChecker } = initNgChecker({ ngConfig, favConfig });
            const toggleFavNg = (command, param) => {
                let [cmd, namespace, key] = command.split('-');
                let _config = namespace === 'fav' ? favConfig : ngConfig;
                _config.refresh();
                const value = param.value.trim();
                let ngs = _config.props[key].trim().split(/[\r\n]/);
                const isContain = ngs.includes(value);
                if (cmd === 'remove' || (cmd === 'toggle' && isContain)) {
                    ngs = ngs.filter((line) => {
                        if (line === value) {
                            window.console.info('%c-%s:%s', 'background: cyan', key, value);
                        }
                        return line !== value;
                    });
                    cmd = 'remove';
                }
                else {
                    ngs.push(value);
                    window.console.info('%c+%s:%s', 'background: cyan', key, value);
                    cmd = 'add';
                }
                ngs = _.uniq(ngs);
                _config.props[key] = ngs.join('\n').trim();
                const className = namespace === 'fav' ? 'is-fav-favorited' : 'is-ng-rejected';
                Array.prototype.forEach.call(document.querySelectorAll(`[data-watch-id="${CSS.escape(String(param.watchId))}"]`), item => { item.classList.toggle(className, cmd === 'add'); });
            };
            return (command, param, src) => {
                switch (command) {
                    case 'info':
                        return info(param);
                    case 'load':
                        return QueueLoader.load(param);
                    case 'fav-status':
                        return QueueLoader.load(param).then((result) => {
                            if (!result || result.status === 'fail' || result.code === 'DELETED') {
                                return Promise.reject({ status: 'unknown', result });
                            }
                            if (ngChecker.isMatch(result)) {
                                return { status: 'ng', result };
                            }
                            if (favChecker.isMatch(result)) {
                                return { status: 'favorite', result };
                            }
                            return { status: 'default', result };
                        });
                    case 'mylist-window':
                        window.open(protocol + '//www.nicovideo.jp/mylist_add/video/' + param, 'nicomylistadd', 'width=500, height=400, menubar=no, scrollbars=no');
                        break;
                    case 'twitter-hash-open':
                        window.open('https://twitter.com/hashtag/' + param + '?src=hash');
                        break;
                    case 'open-mylist-open':
                        window.open(protocol + '//www.nicovideo.jp/openlist/' + param);
                        break;
                    case 'mylist-comment-open':
                        window.open(protocol + '//www.nicovideo.jp/mylistcomment/video/' + param);
                        break;
                    case 'zenza-open-now':
                        if (window.ZenzaWatch.config &&
                            window.ZenzaWatch.config.getValue('enableSingleton')) {
                            window.ZenzaWatch.external.sendOrExecCommand('openNow', param);
                        }
                        else {
                            window.ZenzaWatch.external.execCommand('openNow', param);
                        }
                        break;
                    case 'zenza-open':
                        if (window.ZenzaWatch.config.getValue('enableSingleton')) {
                            window.ZenzaWatch.external.sendOrOpen(param);
                        }
                        else {
                            window.ZenzaWatch.external.open(param);
                        }
                        break;
                    case 'playlist-inert':
                        window.ZenzaWatch.external.playlist.insert(param);
                        break;
                    case 'playlist-queue':
                        window.ZenzaWatch.external.playlist.add(param);
                        break;
                    case 'deflist-add':
                        src.notifyBeginDeflistUpdate('is-deflistUpdating');
                        return deflistAdd(param)
                            .then(util.getSleepPromise(1000, 'deflist-add'))
                            .then((result) => {
                            src.notifyEndDeflistUpdate(result);
                        }, (err) => {
                            console.error('deflist-add-result', err);
                            src.notifyFailDeflistUpdate(err);
                        });
                    case 'deflist-remove':
                        src.notifyBeginDeflistUpdate('is-deflistUpdating');
                        return deflistRemove(param)
                            .then(util.getSleepPromise(1000, 'deflist-remove'))
                            .then(() => {
                            src.notifyEndDeflistUpdate({ message: '削除しました' });
                        }, (err) => {
                            console.error('deflist-remove-result', err);
                            src.notifyFailDeflistUpdate(err);
                        });
                    case 'add-ng-word':
                    case 'add-ng-tag':
                    case 'add-ng-owner':
                    case 'add-fav-word':
                    case 'add-fav-tag':
                    case 'add-fav-owner':
                    case 'remove-ng-word':
                    case 'remove-ng-tag':
                    case 'remove-ng-owner':
                    case 'remove-fav-word':
                    case 'remove-fav-tag':
                    case 'remove-fav-owner':
                    case 'toggle-ng-word':
                    case 'toggle-ng-tag':
                    case 'toggle-ng-owner':
                    case 'toggle-fav-word':
                    case 'toggle-fav-tag':
                    case 'toggle-fav-owner':
                        toggleFavNg(command, param);
                        break;
                }
            };
        };
        const initExternal = (dispatcher, hoverMenu, infoView, ngLifecycle) => {
            MylistPocket.external = {
                info: (watchId) => { return dispatcher('info', watchId); },
                load: (watchId) => { return dispatcher('load', watchId, { expireTime: 60 * 60 * 1000 }); },
                getFavStatus: (watchId) => { return dispatcher('fav-status', watchId); },
                observe: (params /*{query, container, closest}*/) => { ngLifecycle.observe(params); },
                hide: () => {
                    hoverMenu.hide();
                    infoView.hide();
                }
            };
            MylistPocket.isReady = true;
            const ev = new CustomEvent('MylistPocketInitialized', { detail: { MylistPocket } });
            document.body.dispatchEvent(ev);
            // 過去の互換用
            if (window.jQuery) {
                window.jQuery('body').trigger('MylistPocketReady', MylistPocket);
            }
        };
        /*
         * Task 092: 同時に読み込む数を本当に MAX_LOAD（6）件以下にする。
         * 以前は6個の Promise の配列を Promise.race で待っていたため、完了時間がばらつくと、
         * 「どれか1つが終わった」ことで待っていた多くの要求が同時に動き始め、6件を超えていた
         * （再現試験で最大13〜16件）。今は、動いている数を数えて、空いた分だけ待ち行列の先頭から始める（先に来た順）。
         * 1件の成功後の50ms・失敗後の1000msの待ちは、以前と同じくその枠の中で待つ。
         * 1件が失敗・例外になっても枠は必ず戻し、残りの要求は止めない。
         */
        const QueueLoader = (() => {
            const MAX_LOAD = 6;
            const waiting = [];
            let active = 0;
            const startNext = () => {
                while (active < MAX_LOAD && waiting.length > 0) {
                    const { run, resolve, reject } = waiting.shift();
                    active++;
                    let promise;
                    try {
                        promise = Promise.resolve(run());
                    }
                    catch (e) {
                        promise = Promise.reject(e);
                    }
                    promise
                        .then(resolve, reject)
                        .then(() => {
                        active--;
                        startNext();
                    });
                }
            };
            const load = function (watchId, item, isCancelled) {
                // Optional per-NG-session cancellation. Shared hover/favourite calls
                // without this argument keep their existing queue behavior.
                const cancelled = () => typeof isCancelled === 'function' && isCancelled();
                const onLoad = (info) => {
                    if (cancelled()) {
                        return { status: 'cancelled' };
                    }
                    if (item) {
                        watchId = info.watchId;
                        item.setAttribute('data-watch-id', watchId);
                        item.setAttribute('data-thumb-info', JSON.stringify(info));
                    }
                    const sleepTime = info.fromCache ? 0 : 50;
                    return (util.getSleepPromise(sleepTime, 'success-' + watchId))(info);
                };
                const onFail = (error) => cancelled() ?
                    { status: 'cancelled' } :
                    util.getSleepPromise(1000, 'fail-' + watchId)(error);
                return new Promise((resolve, reject) => {
                    waiting.push({
                        run: () => {
                            if (cancelled()) {
                                return { status: 'cancelled' };
                            }
                            if (item) {
                                item.classList.add('is-ng-current');
                            }
                            return ThumbInfoLoader.load(watchId).then(onLoad, onFail);
                        },
                        resolve,
                        reject
                    });
                    startNext();
                });
            };
            return {
                load,
                MAX_LOAD,
                get activeCount() { return active; },
                get waitingCount() { return waiting.length; }
            };
        })();
        const waitForDom = async (query, timeout = 30000) => {
            const deadline = Date.now() + timeout;
            while (Date.now() < deadline) {
                const dom = document.querySelector(query);
                if (dom) {
                    return dom;
                }
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
            throw new Error('timeout');
        };
        const getNgEnv = async () => {
            if (location.host === 'www.nicovideo.jp' &&
                (location.pathname.startsWith('/tag') ||
                    location.pathname.startsWith('/search')) &&
                (await window.cookieStore?.get('new_search').catch(() => null))?.value === "false") {
                return {
                    query: '.item[data-video-id]:not(.is-ng-wait)',
                    container: Array.from(document.querySelectorAll('.contentBody .videoListInner')),
                    subtree: false
                };
            }
            if (location.host === 'www.nicovideo.jp' &&
                (location.pathname.startsWith('/tag') ||
                    location.pathname.startsWith('/search') ||
                    location.pathname.startsWith('/ranking'))) {
                await waitForDom('[data-anchor-page="tag"],[data-anchor-page="search"],[data-anchor-page^="ranking_"]');
                return {
                    query: '[href*="watch/"]:is([data-anchor-page="tag"],[data-anchor-page="search"],[data-anchor-page^="ranking_"]):not(.is-ng-wait)',
                    container: document.querySelector('[aria-label="nicovideo-content"]'),
                    subtree: true
                };
            }
            if (location.host === 'www.nicovideo.jp' &&
                document.querySelector('#MyPageNicorepoApp, #UserPageNicorepoApp')) {
                return {
                    query: '.NicorepoTimelineItem:not(.is-ng-wait)',
                    container: document.querySelector('#MyPageNicorepoApp, #UserPageNicorepoApp'),
                };
            }
            if (location.host === 'ch.nicovideo.jp' &&
                location.pathname.startsWith('/search')) {
                return {
                    query: '.item:not(.is-ng-wait)',
                    container: document.querySelector('.site_body')
                };
            }
            if (location.host === 'search.nicovideo.jp') {
                return {
                    query: '.video:not(.is-ng-wait)',
                    container: document.querySelector('#row-results')
                };
            }
            return { query: null, container: null };
        };
        const initRankingNgStyle = (ngConfig) => {
            // One stylesheet follows live configuration, including OFF-at-startup and
            // ranking cards inserted by later SPA navigation.
            const style = document.createElement('style');
            document.head.appendChild(style);
            const update = () => {
                const tags = ngConfig.props.enable ? String(ngConfig.props.tag || '') : '';
                style.textContent = [...new Set(tags.split(/[\r\n]/).map(tag => tag.trim()).filter(Boolean))]
                    .map(hideTagCss).join('\n');
            };
            ngConfig.onkey('enable', update);
            ngConfig.onkey('tag', update);
            update();
        };
        const initNgConfig = (onEnable) => {
            const ngConfig = config.namespace('ng');
            const favConfig = config.namespace('fav');
            // Keep the subscription alive even when NG is OFF at startup.
            const updateEnable = (v) => {
                const enabled = !!v;
                document.body.classList.toggle('is-ng-disable', !enabled);
                if (typeof onEnable === 'function') {
                    onEnable(enabled);
                }
            };
            ngConfig.onkey('enable', updateEnable);
            updateEnable(ngConfig.props.enable);
            return { ngConfig, favConfig };
        };
        const initNgChecker = ({ ngConfig, favConfig }) => {
            const ngChecker = new NgChecker({
                word: ngConfig.props.word,
                tag: ngConfig.props.tag,
                owner: ngConfig.props.owner
            });
            ngConfig.on('update', bounce.time(({ key, value }) => {
                ngChecker.init({
                    word: ngConfig.props.word,
                    tag: ngConfig.props.tag,
                    owner: ngConfig.props.owner
                });
            }, 100));
            const favChecker = new MatchChecker({
                word: favConfig.props.word,
                tag: favConfig.props.tag,
                owner: favConfig.props.owner
            });
            favConfig.on('update', bounce.time(({ key, value }) => {
                favChecker.init({
                    word: favConfig.props.word,
                    tag: favConfig.props.tag,
                    owner: favConfig.props.owner
                });
            }, 100));
            return { ngChecker, favChecker };
        };
        const initIntersectionObserver = (onInview) => {
            const onItemInview = (item) => {
                let watchId = item.dataset.id ||
                    item.dataset.videoId ||
                    item.dataset.watchId ||
                    item.dataset.decorationVideoId;
                const ignore = () => item.classList.add('is-ng-ignore');
                if (!watchId) {
                    const a = item instanceof HTMLAnchorElement ? item : item.querySelector('a[href*=\'watch/\'],a[href*="shorts/"]');
                    let m;
                    if (a != null &&
                        a.hostname === 'www.nicovideo.jp' &&
                        (m = /^\/(watch|shorts)\/([a-z0-9]+)/.exec(a.pathname)) !== null) {
                        watchId = m[2];
                    }
                }
                if (!watchId) {
                    item.classList.add('no-watch-id');
                    return ignore();
                }
                item.classList.add('is-ng-queue');
                onInview(item, watchId);
            };
            const intersectionObserver = new window.IntersectionObserver(entries => {
                entries.filter(entry => entry.isIntersecting).forEach(entry => {
                    const item = entry.target;
                    intersectionObserver.unobserve(item);
                    onItemInview(item);
                });
            }, { rootMargin: '400px' });
            return intersectionObserver;
        };
        const initNgDom = ({ intersectionObserver, query, closest, container, subtree }) => {
            subtree = typeof subtree !== 'boolean' ? false : subtree;
            if (!container) {
                return () => { };
            }
            // NG can be enabled repeatedly; do not append another style sheet.
            if (!initNgDom._styleAdded) {
                util.addStyle(__ng_css__);
                initNgDom._styleAdded = true;
            }
            const observed = new Set();
            const update = (container) => {
                let items = (container || document).querySelectorAll(query);
                if (!items || items.length < 1) {
                    return;
                }
                if (closest) {
                    let tmp = [];
                    [...items].forEach(item => {
                        const c = item.closest(closest);
                        if (c && !tmp.includes(c)) {
                            tmp.push(c);
                        }
                    });
                    items = tmp;
                }
                if (!items || items.length < 1) {
                    return;
                }
                [...items].forEach(item => {
                    //if (item.offsetLeft < 0) { return; }
                    if (item.classList.contains('is-ng-ignore')) {
                        return;
                    }
                    item.classList.add('is-ng-wait');
                    observed.add(item);
                    intersectionObserver.observe(item);
                });
            };
            update();
            const mutationObserver = new MutationObserver(mutations => {
                for (const record of mutations) {
                    const container = record.target;
                    // A long-lived page can replace whole result lists without toggling NG.
                    // Release removed cards instead of retaining every past DOM subtree.
                    for (const removed of record.removedNodes || []) {
                        for (const item of observed) {
                            if (removed === item || removed.contains?.(item)) {
                                intersectionObserver.unobserve(item);
                                observed.delete(item);
                                item.classList.remove('is-ng-wait', 'is-ng-queue', 'is-ng-current');
                            }
                        }
                    }
                    if (record.addedNodes && record.addedNodes.length) {
                        update(container);
                    }
                }
            });
            const containers = Array.isArray(container) ? container : [container];
            containers.forEach(container => {
                container.dataset.isWatching = 1;
                mutationObserver.observe(container, { childList: true, characterData: false, attributes: false, subtree });
            });
            return () => {
                mutationObserver.disconnect();
                intersectionObserver.disconnect();
                containers.forEach(container => {
                    delete container.dataset.isWatching;
                });
                // A later ON cycle must be allowed to scan these existing DOM nodes.
                observed.forEach(item => {
                    item.classList.remove('is-ng-wait', 'is-ng-queue', 'is-ng-current');
                });
                observed.clear();
            };
        };
        const initNg = async (params, isCurrent = () => true, ngContext) => {
            if (!window.IntersectionObserver || !isCurrent()) {
                return;
            }
            let { query, container, closest, subtree, callback } = params ? params : await getNgEnv();
            // Discovery may await page DOM while NG is toggled OFF.
            if (!isCurrent() || !query || !container ||
                (Array.isArray(container) && !container.length)) {
                return;
            }
            const { ngConfig, favConfig } = ngContext || initNgConfig();
            if (!ngConfig || !ngConfig.props.enable || !isCurrent()) {
                return;
            }
            const { ngChecker, favChecker } = ngContext?.checkers ||
                initNgChecker({ ngConfig, favConfig });
            // Each card owns only its newest NG request within this observer session.
            const cardRequests = new WeakMap();
            const failedCodeClasses = new WeakMap();
            const onItemInview = (item, watchId) => {
                if (!isCurrent() || !ngConfig.props.enable) {
                    return;
                }
                const requestId = (cardRequests.get(item) || 0) + 1;
                cardRequests.set(item, requestId);
                const owned = () => cardRequests.get(item) === requestId;
                const cancelled = () => !owned() || !isCurrent() || !ngConfig.props.enable;
                const clearFailure = () => {
                    item.classList.remove('is-ng-failed');
                    const code = failedCodeClasses.get(item);
                    if (code) {
                        item.classList.remove(code);
                    }
                    failedCodeClasses.delete(item);
                };
                const loadLazy = () => {
                    const lazyImage = item.querySelector('.jsLazyImage');
                    if (lazyImage) {
                        const origImage = lazyImage.getAttribute('data-original');
                        if (origImage) {
                            lazyImage.src = origImage;
                            lazyImage.classList.remove('jsLazyImage');
                        }
                    }
                };
                QueueLoader.load(watchId, item, cancelled).then(info => {
                    // An older result must not clear the newer request's loading state.
                    if (!owned()) {
                        return;
                    }
                    item.classList.remove('is-ng-current');
                    if (!isCurrent() || !ngConfig.props.enable ||
                        info?.status === 'cancelled') {
                        loadLazy();
                        return;
                    }
                    const malformed = !info || typeof info !== 'object' ||
                        Object.prototype.toString.call(info) === '[object Error]' ||
                        !info.owner || typeof info.owner !== 'object';
                    if (malformed || info.status === 'fail' || info.code === 'DELETED') {
                        const code = typeof info?.code === 'string' &&
                            /^[a-z0-9_-]{1,48}$/i.test(info.code) ? info.code : 'is-no-data';
                        clearFailure();
                        // Do not show both a previous NG verdict and a new failure.
                        item.classList.remove('is-ng-rejected', 'is-ng-resolved', 'is-fav-favorited');
                        if (!malformed && info.code !== 'COMMUNITY') {
                            console.warn('NG thumbnail unavailable', watchId, code);
                        }
                        item.classList.add('is-ng-failed', code);
                        failedCodeClasses.set(item, code);
                    }
                    else {
                        clearFailure();
                        if (callback) {
                            return callback(item, { watchId, info, isNg: ngChecker.isNg(info), isFav: favChecker.isMatch(info) });
                        }
                        // Re-enabling NG may classify a previously processed card again.
                        // Never leave conflicting old and new result classes attached.
                        const rejected = !!ngChecker.isNg(info);
                        item.classList.toggle('is-ng-rejected', rejected);
                        item.classList.toggle('is-ng-resolved', !rejected);
                        item.classList.toggle('is-fav-favorited', !!favChecker.isMatch(info));
                        for (let img of item.querySelectorAll('img.videoThumbnail.preview')) {
                            // Reuse known candidates with the shared source policy; do not
                            // fetch watch pages merely because an item entered the list.
                            PocketThumbnail.install(img, PocketThumbnail.metadataUrls(info.thumbnail, PocketThumbnail.legacyUrls(info.thumbnail, util.hasLargeThumbnail(info.id || info.watchId || watchId))), isCurrent);
                        }
                        let label = item.querySelector('.label');
                        item.dataset.title = info.title;
                        // チャンネル動画のリンクを watch/so〜 に置き換える
                        if (!(info.id || '').startsWith('so')) {
                            return;
                        }
                        if (label &&
                            item.classList.contains('videoLink')) {
                            label.textContent = info.id;
                            item.dataset.param = item.dataset.videoId = info.id;
                            item.href = `https://www.nicovideo.jp/watch/${info.id}`;
                        }
                        for (let a of item.querySelectorAll(`a[href*="watch/${watchId}"]`)) {
                            let href = a.getAttribute('href');
                            href = href.replace(/watch\/([0-9]+)/, `watch/${info.id}`);
                            a.setAttribute('href', href.replace(/^http:/, 'https:'));
                        }
                        for (let a of item.querySelectorAll(`a[href*="shorts/${watchId}"]`)) {
                            let href = a.getAttribute('href');
                            href = href.replace(/shorts\/([0-9]+)/, `shorts/${info.id}`);
                            a.setAttribute('href', href.replace(/^http:/, 'https:'));
                        }
                    }
                    loadLazy();
                }).catch(() => {
                    if (!owned()) {
                        return;
                    }
                    item.classList.remove('is-ng-current');
                    if (isCurrent() && ngConfig.props.enable) {
                        clearFailure();
                        item.classList.remove('is-ng-rejected', 'is-ng-resolved', 'is-fav-favorited');
                        item.classList.add('is-ng-failed');
                    }
                    loadLazy();
                });
            };
            const intersectionObserver = initIntersectionObserver(onItemInview);
            return initNgDom({ intersectionObserver, query, container, closest, subtree });
        };
        const createNgLifecycle = () => {
            const scopes = [];
            let generation = 0;
            let enabled = false;
            let context;
            const startScope = (scope) => {
                if (scope.startedIn === generation) {
                    return scope.pending || Promise.resolve();
                }
                scope.startedIn = generation;
                const session = generation;
                const isCurrent = () => enabled && generation === session;
                scope.pending = Promise.resolve()
                    .then(() => initNg(scope.params, isCurrent, context))
                    .then(dispose => {
                    if (!isCurrent()) {
                        if (typeof dispose === 'function') {
                            dispose();
                        }
                        return;
                    }
                    scope.stop = typeof dispose === 'function' ? dispose : null;
                })
                    .catch(error => {
                    if (isCurrent()) {
                        window.console.warn('Optional NG observer failed', error);
                    }
                });
                return scope.pending;
            };
            const updateEnabled = (value) => {
                const next = !!value;
                if (enabled === next) {
                    return;
                }
                enabled = next;
                generation++;
                for (const scope of scopes) {
                    if (scope.stop) {
                        scope.stop();
                        scope.stop = null;
                    }
                    scope.startedIn = null;
                }
                if (enabled) {
                    for (const scope of scopes) {
                        startScope(scope);
                    }
                }
            };
            // Exactly one enable listener, even when initially OFF.
            context = initNgConfig(updateEnabled);
            context.checkers = initNgChecker(context);
            return {
                ngConfig: context.ngConfig,
                observe(params) {
                    const existing = scopes.find((scope) => scope.params === params);
                    if (existing) {
                        return existing.pending || Promise.resolve();
                    }
                    const scope = { params, stop: null, pending: null, startedIn: null };
                    scopes.push(scope);
                    return enabled ? startScope(scope) : Promise.resolve();
                }
            };
        };
        // 通常クリックをサイトの画面遷移より先に処理する。動的に追加されたリンクも対象。
        const openPocketLinkInNewTab = (event) => {
            if (!config.props.videoInfo.openNewWindow || event.defaultPrevented ||
                event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                return;
            }
            const path = event.composedPath();
            const link = path.find((node) => node.matches?.('a[href]'));
            if (!link || link.hasAttribute('download') || !/^https?:$/.test(link.protocol)) {
                return;
            }
            const inPopup = path.some((node) => node.id === 'mylistPocket-popup');
            const inControl = path.some((node) => node.matches?.('button, input, select, textarea, [role="button"], [contenteditable="true"], .mylistPocketHoverMenu, .zenzaVideoPlayerDialog'));
            if (inControl) {
                return;
            }
            if (!inPopup) {
                if (location.hostname !== 'www.nicovideo.jp' || link.origin !== location.origin ||
                    !/^\/(watch|shorts|tag)\/[^/]+/.test(link.pathname) ||
                    path.some((node) => node.matches?.('.command, .zenzaHoverMenu, .nrn-card-tools, .nrn-action-pane, .nrn-movie-info-toggle, .nrn-movie-info-container, .nrn-description, .nrn-compact-owner'))) {
                    return;
                }
            }
            event.preventDefault();
            event.stopImmediatePropagation();
            window.open(link.href, '_blank', 'noopener,noreferrer');
        };
        const init = async () => {
            window.console.log('%cMylistPocket 0.5.112-task1186', 'background: #ccf;');
            await config.promise('restore');
            window.addEventListener('click', openPocketLinkInNewTab, true);
            initDom();
            initZenzaBridge();
            const infoView = createVideoInfoView();
            const dispatcher = createCommandDispatcher({ infoView });
            infoView.on('command', dispatcher);
            const hoverMenu = new HoverMenu();
            hoverMenu.on('info', (watchId) => {
                hoverMenu.isBusy = true;
                // Task 079: 以前は成功時(.then)だけ is-busy を外していたため、情報パネルの
                // 表示処理が例外や失敗で終わると、ホバーメニューが透明・クリック不可の
                // まま二度と戻らなかった（「？を押すと消えて、それ以降現れない」の正体）。
                // 成功・失敗・同期例外のどれでも必ず外す。
                Promise.resolve()
                    .then(() => dispatcher('info', watchId))
                    .catch(err => { window.console.error('MylistPocket: 動画情報の表示に失敗', err); })
                    .finally(() => { hoverMenu.isBusy = false; });
            });
            hoverMenu.on('deflist-add', (watchId, src) => {
                dispatcher('deflist-add', watchId, src);
            });
            hoverMenu.on('deflist-remove', (watchId, src) => {
                dispatcher('deflist-remove', watchId, src);
            });
            hoverMenu.on('playlist-queue', (watchId, src) => {
                dispatcher('playlist-queue', watchId, src);
            });
            MylistPocket.debug.hoverMenu = hoverMenu;
            const ngLifecycle = createNgLifecycle();
            const ngConfig = ngLifecycle.ngConfig;
            initRankingNgStyle(ngConfig);
            await ngLifecycle.observe().catch(() => {
                console.warn('Optional NG initialization unavailable');
            });
            if (config.props.nicoad.hide) {
                util.addStyle(nicoadHideCss);
            }
            if (document.querySelector('a[data-anchor-page^="ranking_"]') != null) {
                if (config.props.responsive.matrix) {
                    util.addStyle(responsiveCss);
                }
            }
            initExternal(dispatcher, hoverMenu, infoView, ngLifecycle);
        };
        init();
    };
    //@require Emitter
    //@require parseThumbInfo
    //@require workerUtil
    //@require IndexedDbStorage
    //@require ThumbInfoCacheDb
    window.MylistPocketLib = {
        workerUtil
    };
    const thumbInfoApi = async function () {
        //@require gate
        const { post, parseUrl, uFetch, init } = gate();
        // Finish asynchronous setup before advertising readiness: the parent sends its
        // first request as soon as init() opens the already-started message port.
        const db = await ThumbInfoCacheDb.open().catch(() => null);
        const { port, TOKEN } = init({ prefix: `thumbInfo${PRODUCT}`, type: 'thumbInfo' });
        port.addEventListener('message', async (e) => {
            const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
            const { body, sessionId, token } = data;
            const { command, params } = body;
            if (command !== 'fetch') {
                return;
            }
            const p = parseUrl(params.url);
            if (TOKEN !== token ||
                p.hostname !== location.host ||
                !p.pathname.startsWith('/api/getthumbinfo/')) {
                console.log('invalid msg: ', { origin: e.origin, tokenMatches: TOKEN === token, command: body && body.command });
                return;
            }
            params.options = params.options || {};
            const watchId = params.url.split('/').reverse()[0];
            const expiresAt = Date.now() - (params.options.expireTime || 0);
            const cache = db ? await db.get(watchId).catch(() => null) : null;
            if (cache && cache.thumbInfo.status === 'ok' && cache.updatedAt > expiresAt) {
                return post({ status: 'ok', command, params: cache.thumbInfo }, { sessionId });
            }
            delete params.options.credentials;
            return uFetch(params, sessionId)
                .then((res) => res.text())
                .then(async (xmlText) => {
                let thumbInfo = parseThumbInfo(xmlText);
                if (thumbInfo.status === 'ok') {
                    if (db)
                        db.put(xmlText, thumbInfo).catch(() => console.warn('Thumbnail cache write failed'));
                }
                else if (cache && cache.thumbInfo.status === 'ok') {
                    thumbInfo = cache.thumbInfo;
                }
                const result = { status: 'ok', command, params: thumbInfo };
                post(result, { sessionId });
            }).catch(({ status, message }) => {
                if (cache && cache.thumbInfo.status === 'ok') {
                    return post({ status: 'ok', command, params: cache.thumbInfo }, { sessionId });
                }
                return post({ status, message, command }, { sessionId });
            });
        });
    };
    const loadGm = () => {
        const script = document.createElement('script');
        script.id = `${PRODUCT}Loader`;
        script.setAttribute('type', 'text/javascript');
        script.setAttribute('charset', 'UTF-8');
        script.append(`
    (() => {
      const {Handler, PromiseHandler, Emitter} = (${EmitterInitFunc.toString()})();
      ${parseThumbInfo.toString()}

      (${monkey.toString()})("${PRODUCT}");
    })();`);
        (document.head || document.documentElement).append(script);
    };
    const host = window.location.host || '';
    if (host === 'ext.nicovideo.jp' &&
        window.name.indexOf(`thumbInfo${PRODUCT}Loader`) >= 0) {
        thumbInfoApi();
    }
    else if (window === top) {
        loadGm();
    }
});
