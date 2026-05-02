# PKG Weekly Stats

Show weekly NPM download stats and version breakdown for any package in the terminal.

![Preview](https://raw.githubusercontent.com/burakcanince/pkg-weekly-stats/main/preview.png)

## Install

```bash
npx pkg-weekly-stats <package-name>
```

Or install globally:

```bash
npm install -g pkg-weekly-stats

pkg-weekly-stats <package-name>
```

## Usage

```bash
pkg-weekly-stats <package-name> [options]
```

### Examples

```bash
pkg-weekly-stats --help || pkg-weekly-stats -h

pkg-weekly-stats react

pkg-weekly-stats react --version || pkg-weekly-stats react -v

pkg-weekly-stats react --json

pkg-weekly-stats react --no-color
```

### Options

| Flag              | Description                             |
| ----------------- | --------------------------------------- |
| `-h`, `--help`    | Show help message                       |
| `-v`, `--version` | Show latest package version             |
| `--json`          | Show raw JSON output instead of a chart |
| `--no-color`      | Disable ANSI colors                     |

## License

MIT
