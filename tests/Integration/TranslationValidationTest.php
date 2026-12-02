<?php

declare(strict_types=1);

namespace TP\Tests\Integration;

/**
 * Validates translation files for completeness and consistency
 */
class TranslationValidationTest extends IntegrationTestCase
{
    private const LOCALES = ['de', 'en', 'es'];
    private const REFERENCE_LOCALE = 'de'; // Reference locale to compare against

    protected function setUp(): void
    {
        parent::setUp();
        // No database cleanup needed for translation validation
    }

    /**
     * Test that all locale files exist
     */
    public function testAllLocaleFilesExist(): void
    {
        echo "\n=== Testing Locale Files Existence ===\n";

        foreach (self::LOCALES as $locale) {
            $filePath = $this->localeFile($locale);
            $this->assertFileExists($filePath, "Locale file for {$locale} must exist");
            echo "   ✓ Locale file exists: {$locale}.json\n";
        }

        echo "\n=== Locale Files Existence Tests Passed! ===\n\n";
    }

    /**
     * Test that all locale files have identical translation keys
     */
    public function testAllLocalesHaveIdenticalKeys(): void
    {
        echo "\n=== Testing Translation Key Consistency ===\n";

        $localeData = [];
        foreach (self::LOCALES as $locale) {
            $filePath = $this->localeFile($locale);
            $localeData[$locale] = $this->loadLocale($locale);
        }

        $referenceKeys = $this->extractKeys($localeData[self::REFERENCE_LOCALE]);
        $referenceCount = count($referenceKeys);
        echo "\n1. Reference locale ({self::REFERENCE_LOCALE}) has {$referenceCount} keys\n";

        foreach (self::LOCALES as $locale) {
            if ($locale === self::REFERENCE_LOCALE) {
                continue;
            }

            $keys = $this->extractKeys($localeData[$locale]);
            $keyCount = count($keys);

            // Check for missing keys
            $missing = array_diff($referenceKeys, $keys);
            $this->assertEmpty(
                $missing,
                "Locale '{$locale}' is missing keys: " . implode(', ', $missing)
            );

            // Check for extra keys
            $extra = array_diff($keys, $referenceKeys);
            $this->assertEmpty(
                $extra,
                "Locale '{$locale}' has extra keys not in reference: " . implode(', ', $extra)
            );

            $this->assertEquals(
                $referenceCount,
                $keyCount,
                "Locale '{$locale}' must have same number of keys as reference"
            );

            echo "   ✓ Locale '{$locale}' has all {$keyCount} keys\n";
        }

        echo "\n=== Translation Key Consistency Tests Passed! ===\n\n";
    }

    /**
     * Test that no translation values are empty
     */
    /**
     * Texts that are empty in the base on purpose and only filled by a flavour override (empty = not shown),
     * e.g. El Faro's "Benutzername und Passwort stehen auf deiner Mitgliedskarte." after a failed login.
     */
    private const FLAVOUR_ONLY_TEXTS = ['auth.credentials_hint'];

    public function testNoEmptyTranslations(): void
    {
        echo "\n=== Testing for Empty Translations ===\n";

        foreach (self::LOCALES as $locale) {
            echo "\n1. Checking {$locale} for empty values...\n";

            $filePath = $this->localeFile($locale);
            $translations = $this->loadLocale($locale);
            $keysWithValues = $this->extractKeysWithValues($translations);

            $emptyKeys = [];
            foreach ($keysWithValues as $key => $value) {
                if (empty(trim($value)) && !in_array($key, self::FLAVOUR_ONLY_TEXTS, true)) {
                    $emptyKeys[] = $key;
                }
            }

            $this->assertEmpty(
                $emptyKeys,
                "Locale '{$locale}' has empty translations: " . implode(', ', $emptyKeys)
            );

            echo "   ✓ No empty translations in {$locale}\n";
        }

        echo "\n=== Empty Translation Tests Passed! ===\n\n";
    }

    /**
     * Test that specific required translation keys exist
     */
    public function testRequiredKeysExist(): void
    {
        echo "\n=== Testing Required Translation Keys ===\n";

        $requiredKeys = [
            'app.name',
            'app.welcome',
            'nav.home',
            'nav.events',
            'nav.users',
            'nav.logout',
            'languages.de',
            'languages.en',
            'languages.es',
            'auth.login',
            'auth.username',
            'auth.password',
            'events.title',
            'events.register',
            'events.unregister',
            'users.title',
            'validation.required',
            'errors.not_found',
        ];

        foreach (self::LOCALES as $locale) {
            echo "\n1. Checking required keys in {$locale}...\n";

            $filePath = $this->localeFile($locale);
            $translations = $this->loadLocale($locale);
            $keysWithValues = $this->extractKeysWithValues($translations);

            foreach ($requiredKeys as $requiredKey) {
                $this->assertArrayHasKey(
                    $requiredKey,
                    $keysWithValues,
                    "Required key '{$requiredKey}' missing in locale '{$locale}'"
                );
                $this->assertNotEmpty(
                    trim($keysWithValues[$requiredKey]),
                    "Required key '{$requiredKey}' is empty in locale '{$locale}'"
                );
            }

            echo "   ✓ All " . count($requiredKeys) . " required keys present in {$locale}\n";
        }

        echo "\n=== Required Keys Tests Passed! ===\n\n";
    }

    /**
     * Test that language names are consistently defined across all locales
     */
    public function testLanguageNamesConsistent(): void
    {
        echo "\n=== Testing Language Name Consistency ===\n";

        $expectedLanguageNames = [
            'de' => 'Deutsch',
            'en' => 'English',
            'es' => 'Español',
        ];

        foreach (self::LOCALES as $locale) {
            echo "\n1. Checking language names in {$locale}...\n";

            $filePath = $this->localeFile($locale);
            $translations = $this->loadLocale($locale);

            foreach ($expectedLanguageNames as $langCode => $expectedName) {
                $this->assertArrayHasKey('languages', $translations);
                $this->assertArrayHasKey($langCode, $translations['languages']);
                $this->assertEquals(
                    $expectedName,
                    $translations['languages'][$langCode],
                    "Language name for '{$langCode}' should be '{$expectedName}' in all locales"
                );
            }

            echo "   ✓ All language names correct in {$locale}\n";
        }

        echo "\n=== Language Name Consistency Tests Passed! ===\n\n";
    }

    /**
     * Test that the union of all keys across all locales is present in every locale.
     * This catches keys that exist in en or es but are missing from de (reference check alone misses this).
     */
    public function testAllLocalesHaveUnionOfAllKeys(): void
    {
        echo "\n=== Testing Union of All Translation Keys ===\n";

        $localeData = [];
        foreach (self::LOCALES as $locale) {
            $filePath = $this->localeFile($locale);
            $localeData[$locale] = $this->extractKeys($this->loadLocale($locale));
        }

        // Compute union of all keys
        $unionKeys = array_unique(array_merge(...array_values($localeData)));
        sort($unionKeys);

        foreach (self::LOCALES as $locale) {
            $missing = array_diff($unionKeys, $localeData[$locale]);
            $this->assertEmpty(
                $missing,
                "Locale '{$locale}' is missing keys from the union set: " . implode(', ', $missing)
            );
            echo "   ✓ Locale '{$locale}' has all " . count($unionKeys) . " union keys\n";
        }

        echo "\n=== Union Key Tests Passed! ===\n\n";
    }

    /**
     * Extract all translation keys from nested array
     */
    private function localeFile(string $locale): string
    {
        return __DIR__ . "/../../frontend/src/i18n/{$locale}.json";
    }

    private function loadLocale(string $locale): array
    {
        return json_decode((string) file_get_contents($this->localeFile($locale)), true, 512, JSON_THROW_ON_ERROR);
    }

    private function extractKeys(array $array, string $prefix = ''): array
    {
        $keys = [];
        foreach ($array as $key => $value) {
            $fullKey = $prefix ? "{$prefix}.{$key}" : $key;
            if (is_array($value)) {
                $keys = array_merge($keys, $this->extractKeys($value, $fullKey));
            } else {
                $keys[] = $fullKey;
            }
        }
        return $keys;
    }

    /**
     * Extract all translation keys with their values
     */
    private function extractKeysWithValues(array $array, string $prefix = ''): array
    {
        $result = [];
        foreach ($array as $key => $value) {
            $fullKey = $prefix ? "{$prefix}.{$key}" : $key;
            if (is_array($value)) {
                $result = array_merge($result, $this->extractKeysWithValues($value, $fullKey));
            } else {
                $result[$fullKey] = $value;
            }
        }
        return $result;
    }

    /**
     * Every translation key the API can return (apiError('…') calls and the
     * validator's validation.* keys) must exist in every locale.
     */
    public function testAllApiErrorKeysExistInAllLocales(): void
    {
        $keys = [];
        $files = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(__DIR__ . '/../../src'));
        foreach ($files as $file) {
            if ($file->getExtension() !== 'php') {
                continue;
            }
            $source = (string) file_get_contents($file->getPathname());
            preg_match_all("/apiError\(\s*'([a-z0-9_.]+)'/", $source, $m);
            array_push($keys, ...$m[1]);
            if (str_ends_with($file->getPathname(), 'Core/Validator.php')) {
                preg_match_all("/'(validation\.[a-z_]+)'/", $source, $m);
                array_push($keys, ...$m[1]);
            }
        }
        $keys = array_values(array_unique($keys));

        $this->assertContains('errors.not_found', $keys, 'sanity: scan found the router key');
        $this->assertContains('validation.required', $keys, 'sanity: scan found validator keys');

        foreach (self::LOCALES as $locale) {
            $available = $this->extractKeys($this->loadLocale($locale));
            $missing = array_diff($keys, $available);
            $this->assertEmpty($missing, "Locale '{$locale}' is missing API keys: " . implode(', ', $missing));
        }
    }
}
