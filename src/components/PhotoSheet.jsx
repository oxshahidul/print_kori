import { resolvePhotoProduct } from '../lib/print';

/**
 * Lays out one press photo sheet at true millimetre proportions. The same
 * component is used for the on-screen preview and for the direct print sheet.
 *
 * Three ways to fill the grid:
 *  - `src` + `zoom`/`posX`/`posY`: one photo repeated across the cells.
 *  - `items`: a mixed sheet — one entry per cell, each with its own photo,
 *    framing and CSS filter. Used by the group/multi-person photo studio.
 *  - `count`: limits how many photo cells are shown (partial last sheet).
 *
 * `product` may be passed as an already-resolved product (built-in or custom).
 */
export default function PhotoSheet({
  src,
  productKey = 'passport',
  product: productProp = null,
  count = null,
  items = null,
  zoom = 1,
  posX = 50,
  posY = 50,
  colorMode = 'color',
  guides = true,
  mode = 'preview',
  imageFilter = null,
}) {
  const product = productProp || resolvePhotoProduct(productKey);
  const isPrint = mode === 'print';
  const totalCells = Math.max(0, Number(product.cols) * Number(product.rows));
  const itemList = Array.isArray(items) && items.length > 0 ? items : null;
  const requestedCount = itemList
    ? itemList.length
    : Number(count) > 0
      ? Math.floor(Number(count))
      : totalCells || 1;
  const limit = Math.max(1, Math.min(totalCells || 1, requestedCount));
  const visibleCells = totalCells > 0 ? Math.min(limit, totalCells) : 0;
  const showGuides = Boolean(guides && visibleCells > 1);
  const hasPhoto = Boolean(itemList || src);

  const gridWidthMm = product.cols * product.cellWidthMm;
  const gridHeightMm = product.rows * product.cellHeightMm;
  const offsetXMm = (product.sheetWidthMm - gridWidthMm) / 2;
  const offsetYMm = (product.sheetHeightMm - gridHeightMm) / 2;

  const cellWidthPct = (product.cellWidthMm / product.sheetWidthMm) * 100;
  const cellHeightPct = (product.cellHeightMm / product.sheetHeightMm) * 100;
  const cells = [];

  for (let row = 0; row < product.rows; row += 1) {
    for (let col = 0; col < product.cols; col += 1) {
      const leftMm = offsetXMm + col * product.cellWidthMm;
      const topMm = offsetYMm + row * product.cellHeightMm;
      cells.push({
        key: `${row}-${col}`,
        left: (leftMm / product.sheetWidthMm) * 100,
        top: (topMm / product.sheetHeightMm) * 100,
      });
    }
  }
  // Partial/mixed sheets fill from the top-left, just like reading a grid.
  const visible = cells.slice(0, visibleCells);

  const defaultFilter = colorMode === 'bw' ? 'grayscale(1)' : 'none';
  const filterCss =
    imageFilter === null || imageFilter === undefined ? defaultFilter : imageFilter;
  const safeZoom = Math.min(4, Math.max(0.8, Number(zoom) || 1));
  const safeX = Math.min(100, Math.max(0, Number(posX)));
  const safeY = Math.min(100, Math.max(0, Number(posY)));

  return (
    <div
      className="photo-sheet"
      style={{
        position: 'relative',
        overflow: 'hidden',
        boxSizing: 'border-box',
        backgroundColor: '#ffffff',
        width: isPrint ? `${product.sheetWidthMm}mm` : '100%',
        height: isPrint ? `${product.sheetHeightMm}mm` : 'auto',
        aspectRatio: isPrint ? undefined : `${product.sheetWidthMm} / ${product.sheetHeightMm}`,
        printColorAdjust: 'exact',
        WebkitPrintColorAdjust: 'exact',
      }}
    >
      {hasPhoto && visibleCells > 0 ? (
        visible.map((cell, index) => {
          const item = itemList ? itemList[index] || {} : null;
          const cellSrc = itemList ? item.src : src;
          const cellZoom = itemList
            ? Math.min(4, Math.max(0.8, Number(item.zoom) || 1))
            : safeZoom;
          const cellX = itemList
            ? Math.min(100, Math.max(0, Number(item.posX ?? 50)))
            : safeX;
          const cellY = itemList
            ? Math.min(100, Math.max(0, Number(item.posY ?? 50)))
            : safeY;
          const cellFilter = itemList
            ? item.filter ?? (colorMode === 'bw' ? 'grayscale(1)' : 'none')
            : filterCss;
          return (
            <div
              key={cell.key}
              data-photo-cell={index}
              data-photo-id={itemList ? item.photoId || undefined : undefined}
              style={{
                position: 'absolute',
                left: `${cell.left}%`,
                top: `${cell.top}%`,
                width: `${cellWidthPct}%`,
                height: `${cellHeightPct}%`,
                overflow: 'hidden',
                backgroundColor: '#ffffff',
                ...(showGuides
                  ? isPrint
                    ? { boxShadow: 'inset 0 0 0 0.2mm rgba(100,116,139,0.55)' }
                    : { outline: '1px dashed rgba(100,116,139,0.55)', outlineOffset: '-1px' }
                  : {}),
              }}
            >
              {cellSrc ? (
                <img
                  src={cellSrc}
                  alt={
                    itemList
                      ? item.alt || `${product.short} photo ${index + 1}`
                      : visibleCells > 1
                        ? `${product.short} photo copy ${index + 1}`
                        : `${product.short} preview`
                  }
                  draggable={false}
                  style={{
                    display: 'block',
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: `${cellX}% ${cellY}%`,
                    transform: `scale(${cellZoom})`,
                    transformOrigin: `${cellX}% ${cellY}%`,
                    filter: cellFilter,
                    printColorAdjust: 'exact',
                    WebkitPrintColorAdjust: 'exact',
                  }}
                />
              ) : null}
            </div>
          );
        })
      ) : (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            color: '#94a3b8',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {product.valid === false ? 'Adjust the custom size to fit the sheet' : 'Choose a photo to see the press sheet'}
        </div>
      )}
    </div>
  );
}
