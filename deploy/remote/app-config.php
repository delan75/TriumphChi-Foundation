<?php

/*
 * Reports a release's effective Laravel configuration to deploy/remote/release.sh.
 * It boots the application the same way artisan does, so values match what the
 * live site will use, including .env interpolation and config defaults.
 *
 *   php app-config.php <backend-dir> env              prints APP_ENV
 *   php app-config.php <backend-dir> debug            prints true or false
 *   php app-config.php <backend-dir> db-driver        prints the default connection's driver
 *   php app-config.php <backend-dir> mysql-defaults <file>
 *       writes a 0600 MySQL option file with the default connection's credentials
 *       and prints the database name. The password never reaches the command line.
 */

declare(strict_types=1);

$backend = realpath($argv[1] ?? '') ?: '';
$command = $argv[2] ?? '';

if ($backend === '' || ! is_file($backend.'/artisan') || $command === '') {
    fwrite(STDERR, "Usage: php app-config.php <backend-dir> env|debug|db-driver|mysql-defaults <file>\n");
    exit(2);
}

chdir($backend);
require $backend.'/vendor/autoload.php';
$app = require $backend.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$connection = (string) config('database.default');
$database = (array) config("database.connections.{$connection}", []);

switch ($command) {
    case 'env':
        echo $app->environment(), PHP_EOL;
        break;

    case 'debug':
        echo config('app.debug') ? 'true' : 'false', PHP_EOL;
        break;

    case 'db-driver':
        echo (string) ($database['driver'] ?? ''), PHP_EOL;
        break;

    case 'mysql-defaults':
        $file = $argv[3] ?? '';
        if ($file === '') {
            fwrite(STDERR, "mysql-defaults needs an output file.\n");
            exit(2);
        }

        $quote = static fn (mixed $value): string => '"'.addcslashes((string) $value, "\\\"\n").'"';
        $host = $database['host'] ?? '127.0.0.1';
        $lines = ['[client]'];

        if (! empty($database['unix_socket'])) {
            $lines[] = 'socket='.$quote($database['unix_socket']);
        } else {
            $lines[] = 'host='.$quote(is_array($host) ? reset($host) : $host);
            $lines[] = 'port='.(int) ($database['port'] ?? 3306);
        }

        $lines[] = 'user='.$quote($database['username'] ?? '');
        $lines[] = 'password='.$quote($database['password'] ?? '');

        $previous = umask(0077);
        $written = file_put_contents($file, implode("\n", $lines)."\n");
        umask($previous);

        if ($written === false || ! chmod($file, 0600)) {
            fwrite(STDERR, "Could not write the MySQL option file.\n");
            exit(1);
        }

        echo (string) ($database['database'] ?? ''), PHP_EOL;
        break;

    default:
        fwrite(STDERR, "Unknown command: {$command}\n");
        exit(2);
}
