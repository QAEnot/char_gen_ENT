// The portable build supplies embedded URLs. The dev server serves public/ directly.
export const asset=path=>window.novaAssets?.[path]??'./'+path
