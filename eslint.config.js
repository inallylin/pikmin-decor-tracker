import stylistic from '@stylistic/eslint-plugin'
import typescriptParser from '@typescript-eslint/parser'
import vue from 'eslint-plugin-vue'
import vueParser from 'vue-eslint-parser'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

const files = ['**/*.{ts,vue,tsx}']
const ignores = [
    '**/*.js'
]

// 建置產物與工具暫存，全域忽略
const globalIgnores = {
    ignores: ['**/dist/**', '**/.wrangler/**', '**/node_modules/**']
}

const configs = [
    ...vue.configs['flat/recommended'],
    vueTsConfigs.base,
    stylistic.configs.recommended,
    {
        languageOptions: {
            parser: vueParser,
            parserOptions: {
                parser: typescriptParser,
                ecmaVersion: 2020,
                sourceType: 'module',
            },
        },
        plugins: {
            vue,
            '@stylistic': stylistic,
        },
        rules: {
            'vue/no-mutating-props': 'off',
            'eqeqeq': ['error', 'allow-null'],
            'vue/block-lang': 'off',
            'vue/one-component-per-file': 'off',
            'comma-dangle': ['error', 'never'],
            '@typescript-eslint/consistent-type-imports': 'error',
            '@typescript-eslint/no-empty-interface': 'off',
            '@stylistic/arrow-parens': 'off',
            '@stylistic/brace-style': 'off',
            '@stylistic/comma-dangle': 'off',
            '@stylistic/indent': ['error', 2],
            '@stylistic/space-before-function-paren': 'off',
            '@stylistic/quotes': ['error', 'single'],
            'vue/max-attributes-per-line': ['error', {
                singleline: 3,
                multiline: { max: 2 },
            }],
            'vue/html-self-closing': ['error', {
                html: { void: 'never', normal: 'never', component: 'never' },
                svg: 'always',
                math: 'always',
            }],
            '@stylistic/operator-linebreak': 'off',
            '@stylistic/jsx-indent-props': 'off',
            'vue/multi-word-component-names': 0,
            'vue/html-indent': 'off',
            'vue/html-closing-bracket-newline': 'off',
            'vue/singleline-html-element-content-newline': 'off',
            '@typescript-eslint/no-unused-vars': ['error', { caughtErrorsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
            '@typescript-eslint/explicit-module-boundary-types': 'off',
            '@typescript-eslint/no-explicit-any': 'off',
            'prefer-const': 'off',
            '@stylistic/semi': ['error', 'never'],
            '@typescript-eslint/no-empty-object-type': 'off',
            '@typescript-eslint/no-non-null-assertion': 'off',
            'no-bitwise': ['error', { 
                allow: [], // 不允許任何位運算符
                int32Hint: false 
            }],
        },
    },
]

configs.forEach(e => {
    e.files = files
    e.ignores = ignores
})

// 前端一律用 @/ 絕對路徑 import，不用相對路徑
const webAbsoluteImports = {
    files: ['apps/web/src/**/*.{ts,vue,tsx}'],
    rules: {
        'no-restricted-imports': ['error', {
            patterns: [{
                group: ['./*', '../*'],
                message: '請改用 @/ 絕對路徑，例如 @/components/AuthBar.vue'
            }]
        }]
    }
}

export default defineConfigWithVueTs(globalIgnores, configs, webAbsoluteImports, {
    files,
    ignores
})
