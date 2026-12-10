// GENERATED FROM tools/typescript-stage1/comment-src/CommentLayer.ts (Task1183). TypeScript を直して npm run comment:sync を実行する（この JS は手で直さない）。
//===BEGIN===
class CommentLayer {
}
// この数字はレイアウト計算上の仮想領域の物であり、実際に表示するサイズはview依存
CommentLayer.SCREEN = {
    WIDTH_INNER: 512,
    WIDTH_FULL_INNER: 640,
    WIDTH_FULL_INNER_HTML5: 684,
    WIDTH: 512 + 32,
    WIDTH_FULL: 640 + 32,
    OUTER_WIDTH_FULL: (640 + 32) * 1.1,
    HEIGHT: 384
};
CommentLayer.MAX_COMMENT = 10000;
//===END===
export { CommentLayer };
