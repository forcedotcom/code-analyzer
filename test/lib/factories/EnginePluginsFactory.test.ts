import * as path from 'node:path';
import {CodeAnalyzer, CodeAnalyzerConfig, EventType, LogEvent, LogLevel} from '@salesforce/code-analyzer-core';
import {EnginePluginsFactoryImpl} from '../../../src/lib/factories/EnginePluginsFactory.js';

const WORKSPACE_WITH_FLOW = path.resolve(import.meta.dirname, '..', '..', 'fixtures', 'example-workspaces', 'workspace-with-flow');

describe('EnginePluginsFactoryImpl', () => {
	it('Loads expected engines', () => {
		const pluginsFactory = new EnginePluginsFactoryImpl();
		const enginePlugins = pluginsFactory.create();

		expect(enginePlugins).toHaveLength(8);
		expect(enginePlugins[0].getAvailableEngineNames()).toEqual(['eslint']);
		expect(enginePlugins[1].getAvailableEngineNames()).toEqual(['pmd', 'cpd']);
		expect(enginePlugins[2].getAvailableEngineNames()).toEqual(['retire-js']);
		expect(enginePlugins[3].getAvailableEngineNames()).toEqual(['regex']);
		expect(enginePlugins[4].getAvailableEngineNames()).toEqual(['flow']);
		expect(enginePlugins[5].getAvailableEngineNames()).toEqual(['sfge']);
		expect(enginePlugins[6].getAvailableEngineNames()).toEqual(['apexguru']);
		expect(enginePlugins[7].getAvailableEngineNames()).toEqual(['uibundle']);
	});

	describe('flow-analyzer opt-in', () => {
		let core: CodeAnalyzer;
		let errorLogs: LogEvent[];

		beforeEach(async () => {
			core = new CodeAnalyzer(CodeAnalyzerConfig.withDefaults());
			errorLogs = [];
			core.onEvent(EventType.LogEvent, (event: LogEvent) => {
				if (event.logLevel <= LogLevel.Warn) {
					errorLogs.push(event);
				}
			});
			// Only load the lightweight regex engine to keep this test fast.
			const plugins = new EnginePluginsFactoryImpl().create().filter(p => p.getAvailableEngineNames().includes('regex'));
			for (const plugin of plugins) {
				await core.addEnginePlugin(plugin);
			}
		});

		it('does not break unrelated scans', async () => {
			const workspace = await core.createWorkspace([WORKSPACE_WITH_FLOW]);
			const ruleSelection = await core.selectRules(['regex'], {workspace});
			const results = await core.run(ruleSelection, {workspace});

			expect(core.getEngineNames()).not.toContain('flow-analyzer');
			expect(results.getViolations().filter(v => v.getRule().getEngineName() === 'flow-analyzer')).toEqual([]);
			expect(errorLogs).toEqual([]);
		});

		it('uses the Salesforce CLI default org when Flow Analyzer is selected', async () => {
			vi.stubEnv('SF_TARGET_ORG', 'default-flow-org');
			try {
				const flowAnalyzer = new EnginePluginsFactoryImpl().create(true).at(-1)!;
				expect(flowAnalyzer.getAvailableEngineNames()).toEqual(['flow-analyzer']);
				await core.addEnginePlugin(flowAnalyzer);
				expect(core.getEngineConfig('flow-analyzer')).toMatchObject({target_org: 'default-flow-org'});
			} finally {
				vi.unstubAllEnvs();
			}
		});
	});
});
