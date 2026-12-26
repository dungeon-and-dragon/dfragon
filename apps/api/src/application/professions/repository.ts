export type ReadRecipeVisibility = () => Promise<readonly { recipeKey: string; shown: boolean }[]>
