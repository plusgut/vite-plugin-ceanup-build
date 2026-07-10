import fs from "node:fs/promises";
import path from "node:path";

export default function cleanBuild(opt) {
  const verbose = opt?.verbose ?? true;
  const age = opt?.age ?? 60 * 24 * 7;
  let config;

  return {
    name: "clean-build",
    configResolved(resolvedConfig) {
      config = resolvedConfig;
    },
    buildStart: async function (inputOptions) {
      if (config.mode === "production") {
        if (config.build.emptyOutDir === false) {
          const inputs =
            typeof inputOptions.input === "string"
              ? [inputOptions.input]
              : Array.isArray(inputOptions.input)
                ? inputOptions.input
                : Object.values(inputOptions.input);
          const entryMtimes = (
            await Promise.all(
              inputs
                .map((input) => path.relative(config.root, input))
                .map((input) => path.join(config.build.outDir, input))
                .map((output) =>
                  fs
                    .stat(output)
                    .then((outputStat) => outputStat.mtimeMs)
                    .catch(() => null),
                ),
            )
          )
            .filter((entry) => entry !== null)
            .toSorted((a, b) => a - b);

          if (entryMtimes.length > 0) {
            const oldestAllowedMtime = entryMtimes[0] - age * 1000;

            if (verbose) {
              this.info(
                `Cleaning up everything before ${new Date(oldestAllowedMtime).toLocaleString()}`,
              );
            }

            await Promise.all(
              (
                await fs.readdir(config.build.outDir, {
                  withFileTypes: true,
                  recursive: true,
                })
              )
                .filter((entries) => entries.isFile())
                .map(async (file) => {
                  const filePath = path.join(file.parentPath, file.name);
                  const stat = await fs.stat(filePath);

                  if (stat.mtimeMs < oldestAllowedMtime) {
                    if (verbose) {
                      this.info(
                        `Cleaning up old file ${filePath}, it was last modified at ${new Date(stat.mtimeMs).toLocaleString()}`,
                      );
                    }
                    await fs.unlink(filePath);
                  }
                }),
            );
          }
        } else {
          this.warn("build.emptyOutDir needs to be set to false");
        }
      }
    },
  };
}
