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
            'vue/block-order': ['error', { order: ['script', 'template', 'style'] }],
            'vue/one-component-per-file': 'off',
            'comma-dangle': ['error', 'never'],
            '@typescript-eslint/consistent-type-imports': 'error',
            '@typescript-eslint/no-empty-interface': 'off',
            '@stylistic/arrow-parens': 'off',
            '@stylistic/brace-style': 'off',
            '@stylistic/comma-dangle': 'off',
            '@stylistic/indent': ['error', 2],
            // 與 Prettier 一致：async () =>、function () {}、function foo() {}
            '@stylistic/space-before-function-paren': ['error', {
                anonymous: 'always',
                named: 'never',
                asyncArrow: 'always'
            }],
            // 一律用 arrow function：const foo = async () => {}
            'func-style': ['error', 'expression'],
            'no-restricted-syntax': ['error', {
                selector: 'VariableDeclarator > FunctionExpression[generator=false]',
                message: '請改用 arrow function，例如 const foo = () => {}'
            }],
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

// XSS：token 由 JS 保存，禁止插入 HTML 字串與動態執行程式碼（見 CLAUDE.md「安全規則」）
const noHtmlInjection = {
    files,
    // no-implied-eval 只檢查宣告為全域的 setTimeout 等，這裡補上宣告
    languageOptions: {
        globals: Object.fromEntries(
            ['setTimeout', 'setInterval', 'window', 'self', 'globalThis'].map(name => [name, 'readonly'])
        )
    },
    rules: {
        'vue/no-v-html': 'error',
        'vue/no-v-text-v-html-on-component': 'error',
        'no-eval': 'error',
        'no-implied-eval': 'error',
        'no-new-func': 'error',
        'no-restricted-properties': ['error',
            ...['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'srcdoc'].map(property => ({
                property,
                message: '不可插入 HTML 字串（XSS）；請用 Vue 的文字插值'
            })),
            ...['write', 'writeln'].map(property => ({
                object: 'document',
                property,
                message: '不可插入 HTML 字串（XSS）'
            }))
        ]
    }
}

export default defineConfigWithVueTs(globalIgnores, configs, webAbsoluteImports, noHtmlInjection, {
    files,
    ignores
})
