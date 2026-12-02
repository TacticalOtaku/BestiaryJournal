import { mount, unmount } from "svelte";

/**
 * Mount a Svelte 5 component into a Foundry ApplicationV2 host element and expose
 * imperative `{ update, destroy }` lifecycle hooks using `$state.raw` props.
 */
export function mountSvelteComponent(Component, target, initialProps = {}) {
  let currentProps = $state.raw(initialProps);

  const reactiveProps = {};
  for (const key of Object.keys(initialProps)) {
    Object.defineProperty(reactiveProps, key, {
      enumerable: true,
      get() {
        return currentProps[key];
      },
    });
  }

  const instance = mount(Component, {
    target,
    props: reactiveProps,
  });

  return {
    update(nextProps = {}) {
      currentProps = nextProps;
    },
    destroy() {
      unmount(instance);
    },
  };
}
