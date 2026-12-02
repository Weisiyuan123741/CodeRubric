const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync('js/judge.js', 'utf8');
const sandbox = { console, Promise, setTimeout, fetch: null };
sandbox.window = {
  Store: { settings: () => ({ demoMode: true, judgeApi: '' }) }
};
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const Judge = sandbox.window.Judge;

const cases = [
  {
    name: 'C 正确（printf 格式串）',
    payload: {
      language: 'c',
      code: '#include <stdio.h>\nint main(){\n  int a,b,c;\n  scanf("%d %d %d",&a,&b,&c);\n  int m=a;\n  if(b>m) m=b;\n  if(c>m) m=c;\n  printf("最大值是：%d\\n", m);\n  return 0;\n}\n',
      expectedOutput: '最大值是：30',
      totalScore: 100
    },
    expect: 100
  },
  {
    name: 'C 输出写死成错误值',
    payload: {
      language: 'c',
      code: '#include <stdio.h>\nint main(){\n  printf("最大值是：20\\n");\n  return 0;\n}\n',
      expectedOutput: '最大值是：30',
      totalScore: 100
    },
    expect: 40
  },
  {
    name: 'C 漏写分号',
    payload: {
      language: 'c',
      code: '#include <stdio.h>\nint main(){\n  printf("最大值是：30\\n")\n  return 0;\n}\n',
      expectedOutput: '最大值是：30',
      totalScore: 100
    },
    expect: 90
  },
  {
    name: 'Python 正确（表达式输出）',
    payload: {
      language: 'python',
      code: 's = input().strip()\nprint(s[::-1])\n',
      expectedOutput: 'olleh',
      totalScore: 100
    },
    expect: 100
  },
  {
    name: 'Python 缺少冒号',
    payload: {
      language: 'python',
      code: 'x = 1\nif x > 0\n    print("ok")\n',
      expectedOutput: 'ok',
      totalScore: 100
    },
    expect: 90
  },
  {
    name: '空提交',
    payload: { language: 'c', code: '', expectedOutput: 'x', totalScore: 100 },
    expect: 0
  },
  {
    name: 'C 没有 main',
    payload: {
      language: 'c',
      code: '#include <stdio.h>\nvoid f(){ printf("最大值是：30\\n"); }\n',
      expectedOutput: '最大值是：30',
      totalScore: 100
    },
    expect: 70
  },
  {
    name: 'Java 正确',
    payload: {
      language: 'java',
      code: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello, CodeRubric!");\n  }\n}\n',
      expectedOutput: 'Hello, CodeRubric!',
      totalScore: 100
    },
    expect: 100
  }
];

let pass = 0;
cases.forEach((c, i) => {
  const res = Judge._local(c.payload);
  const ok = res.score === c.expect;
  if (ok) pass++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.name}: score=${res.score} (expect ${c.expect})`);
  console.log('      items:', res.items.map(x => `${x.deduction} ${x.label}`).join(' | '));
});

console.log(`\n${pass}/${cases.length} passed`);
