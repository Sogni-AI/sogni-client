// Run the example CLI without an account, network access or native image dependencies.
export function resolve(specifier, context, nextResolve) {
  if (['./credentials.mjs', '../dist/index.js', 'image-size', 'sharp'].includes(specifier)) {
    return { url: import.meta.url, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export default function unusedImageDependency() {
  throw new Error('Unexpected image operation in the text-only example');
}

export const loadCredentials = () => ({ apiKey: 'fixture' });
export const loadTokenTypePreference = () => 'spark';
export const saveTokenTypePreference = () => {};

export const SogniClient = {
  async createInstance() {
    globalThis.fetch = async (url) => {
      console.log('fixture quote', new URL(url).pathname);
      return Response.json({ quote: { project: { costInSpark: 1 } } });
    };
    return {
      account: { refreshBalance: async () => null },
      projects: {
        waitForModels: async () => [{ id: 'ming_image_02_design_int8_convrot' }],
        create(params) {
          console.log('fixture project', JSON.stringify(params));
          process.exit(0);
        }
      }
    };
  }
};
