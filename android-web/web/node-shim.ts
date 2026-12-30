export const fileURLToPath = (u: string) => u;
export default { dirname: () => '/', resolve: (...p: string[]) => p.join('/'), join: (...p: string[]) => p.join('/') };
